import { describe, it, expect } from "vitest";
import { nextDueDate, requiredMonthly, planGoals, goalsBudget, incomeIdeas, monthsUntil } from "@/lib/goals";

const today = "2026-12-14";
const g = (o: any = {}) => ({ id: 1, name: "Goal", target: 60000, saved: 0, target_date: "2027-06-14", kind: "one_time", priority: 2, repeat_months: 0, ...o });

describe("recurring goals", () => {
  it("moves a semester fee to the next due date", () => {
    expect(nextDueDate({ target_date: "2026-07-01", kind: "recurring", repeat_months: 6 }, today)).toBe("2027-01-01");
    expect(nextDueDate({ target_date: "2027-03-10", kind: "recurring", repeat_months: 6 }, today)).toBe("2027-03-10");
    expect(nextDueDate({ target_date: "2026-01-01", kind: "one_time" }, today)).toBe("2026-01-01");
  });
  it("sinking fund for a recurring fee", () => {
    const p = planGoals([g({ name: "Semester fee", target: 60000, target_date: "2027-06-14", kind: "recurring", repeat_months: 6 })], 100000, today);
    expect(p.items[0].yearlyCost).toBe(120000);
    expect(p.items[0].nextDue).toBe("2027-06-14");
    expect(p.items[0].requiredMonthly).toBeGreaterThan(0);
  });
});

describe("required monthly", () => {
  it("short goals are plain cash", () => expect(requiredMonthly(12000, 12)).toBe(1000));
  it("long goals need less per month because savings grow", () => expect(requiredMonthly(120000, 60)).toBeLessThan(2000));
  it("nothing needed when done", () => expect(requiredMonthly(0, 10)).toBe(0));
});

describe("allocation by priority and deadline", () => {
  it("funds the high-priority goal first when money is short", () => {
    const goals = [g({ id: 1, name: "Trip", target: 60000, priority: 3 }), g({ id: 2, name: "Fee", target: 60000, priority: 1 })];
    const p = planGoals(goals, 10000, today);
    expect(p.items[0].name).toBe("Fee");
    expect(p.items[0].status).toBe("funded");
    expect(["partial", "unfunded"]).toContain(p.items[1].status);
    expect(p.feasibleAll).toBe(false); expect(p.shortfall).toBeGreaterThan(0);
  });
  it("breaks priority ties by earliest deadline", () => {
    const p = planGoals([g({ id: 1, name: "Later", target_date: "2028-01-01" }), g({ id: 2, name: "Sooner", target_date: "2027-03-01" })], 100000, today);
    expect(p.items[0].name).toBe("Sooner");
  });
  it("everything affordable means all on time", () => {
    const p = planGoals([g({ target: 12000, target_date: "2027-12-14" })], 5000, today);
    expect(p.feasibleAll).toBe(true); expect(p.items[0].onTime).toBe(true); expect(p.items[0].levers).toEqual([]);
  });
  it("late goals get concrete levers: new date, extra income, lower cost", () => {
    const p = planGoals([g({ target: 120000, target_date: "2027-03-14" })], 5000, today);
    const it = p.items[0];
    expect(it.onTime).toBe(false); expect(it.projectedDate).not.toBeNull(); expect(it.monthsLate).toBeGreaterThan(0);
    expect(it.levers.join(" ")).toMatch(/Move the date/); expect(it.levers.join(" ")).toMatch(/more per month/); expect(it.levers.join(" ")).toMatch(/lower the cost/);
  });
  it("zero budget leaves goals unreachable and says so", () => {
    const p = planGoals([g()], 0, today);
    expect(p.items[0].status).toBe("unfunded"); expect(p.items[0].projectedDate).toBeNull(); expect(p.items[0].levers.join(" ")).toMatch(/15 years/);
  });
  it("completed goals are marked done", () => {
    expect(planGoals([g({ saved: 60000 })], 1000, today).items[0].status).toBe("done");
  });
  it("freed money from a finished goal speeds up the next one", () => {
    const p = planGoals([g({ id: 1, name: "Small", target: 6000, target_date: "2027-06-14", priority: 1 }), g({ id: 2, name: "Big", target: 60000, target_date: "2027-06-14", priority: 2 })], 10000, today);
    expect(p.items[1].projectedDate).not.toBeNull();
  });
});

describe("questions and income scenario", () => {
  it("asks for goals and priorities", () => {
    expect(planGoals([], 1000, today).questions[0]).toMatch(/saving for/);
    expect(planGoals([g({ id: 1 }), g({ id: 2 })], 100000, today).questions.join(" ")).toMatch(/matters most/);
  });
  it("shows how a January raise brings goals closer", () => {
    const p = planGoals([g({ target: 240000, target_date: "2027-12-14" })], 5000, today, { monthlyIncome: 100000, expectedRaisePct: 20 });
    expect(p.raiseScenario).not.toBeNull();
    expect(p.raiseScenario!.extraPerMonth).toBe(10000);
    expect(p.raiseScenario!.changes[0].monthsEarlier).toBeGreaterThan(0);
  });
});

describe("misc", () => {
  it("budget excludes emergency, insurance and debt and keeps 15% for wants", () => {
    expect(goalsBudget({ surplus: 50000, emergency: 10000, insurance: 3000, debtPrepay: 7000 })).toBe(25500);
    expect(goalsBudget({ surplus: -5, emergency: 0, insurance: 0, debtPrepay: 0 })).toBe(0);
  });
  it("income ideas depend on work type", () => {
    expect(incomeIdeas({ employmentType: "freelancer", sector: "other", profession: "Designer", experienceYears: 3 }).join(" ")).toMatch(/retainers/);
    expect(incomeIdeas({ employmentType: "salaried_private", sector: "it_software", profession: "Dev", experienceYears: 3 }).join(" ")).toMatch(/appraisal/);
  });
  it("months until", () => expect(monthsUntil("2026-12-14", "2027-12-14")).toBe(12));
});
