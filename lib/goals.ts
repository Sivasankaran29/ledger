import { inr, type Profile } from "./finance";

export type GoalRow = { id: number; name: string; target: number; saved: number; target_date: string; kind?: string; priority?: number; repeat_months?: number };

export type GoalPlanItem = {
  id: number; name: string; kind: "one_time" | "recurring"; priority: 1 | 2 | 3;
  target: number; saved: number; nextDue: string; monthsLeft: number; remaining: number;
  requiredMonthly: number; allocated: number;
  status: "funded" | "partial" | "unfunded" | "done";
  projectedDate: string | null; monthsLate: number; onTime: boolean;
  yearlyCost: number; levers: string[];
};

export type GoalsPlan = {
  budget: number; totalRequired: number; shortfall: number; feasibleAll: boolean;
  items: GoalPlanItem[]; questions: string[]; raiseScenario: { raisePct: number; startsInMonths: number; extraPerMonth: number; changes: { name: string; monthsEarlier: number }[] } | null;
};

const DAY = 864e5;
const t = (iso: string) => new Date(iso + "T00:00:00Z").getTime();
const addMonths = (iso: string, n: number) => {
  const d = new Date(t(iso));
  const day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
};
export const monthsUntil = (from: string, to: string) => Math.max(0, Math.ceil((t(to) - t(from)) / DAY / 30.4375));
const clampP = (p: unknown): 1 | 2 | 3 => (p === 1 || p === 3 ? p : 2);

/** For recurring goals (e.g. semester fee every 6 months) move the due date forward to the next one on/after today. */
export function nextDueDate(g: Pick<GoalRow, "target_date" | "repeat_months" | "kind">, today: string): string {
  const step = g.kind === "recurring" ? Math.max(1, Math.floor(g.repeat_months || 0)) : 0;
  if (!step) return g.target_date;
  let d = g.target_date, guard = 0;
  while (t(d) < t(today) && guard++ < 400) d = addMonths(d, step);
  return d;
}

/** Savings assumed to grow slowly for long goals; short goals are plain cash (no growth assumed). */
export function assumedRate(monthsLeft: number) { return monthsLeft <= 12 ? 0 : monthsLeft <= 36 ? 5 : 7; }

export function requiredMonthly(remaining: number, monthsLeft: number): number {
  if (remaining <= 0) return 0;
  const m = Math.max(1, monthsLeft);
  const r = assumedRate(m) / 100 / 12;
  if (r === 0) return Math.ceil(remaining / m);
  return Math.ceil(remaining / (((Math.pow(1 + r, m) - 1) / r) * (1 + r)));
}

/** Money available each month for goals: what is left after emergency fund, insurance and debt prepayment, keeping 15% for everyday wants. */
export function goalsBudget(plan: { surplus: number; emergency: number; insurance: number; debtPrepay: number }) {
  return Math.max(0, Math.round((plan.surplus - plan.emergency - plan.insurance - plan.debtPrepay) * 0.85));
}

function nextJanuary(today: string) {
  const y = +today.slice(0, 4);
  return `${y + 1}-01-01`;
}

/** Simulate month by month. Higher-priority goals are paid first; money freed when a goal completes flows to the next. */
function simulate(items: { remaining: number; required: number }[], budgetAt: (m: number) => number, horizon = 180) {
  const rem = items.map((i) => i.remaining);
  const done: (number | null)[] = items.map((i) => (i.remaining <= 0 ? 0 : null));
  for (let m = 1; m <= horizon; m++) {
    let left = budgetAt(m);
    for (let i = 0; i < items.length && left > 0; i++) { // pass 1: planned monthly amount
      if (rem[i] <= 0) continue;
      const pay = Math.min(rem[i], items[i].required, left);
      rem[i] -= pay; left -= pay;
    }
    for (let i = 0; i < items.length && left > 0; i++) { // pass 2: leftover accelerates by priority
      if (rem[i] <= 0) continue;
      const pay = Math.min(rem[i], left);
      rem[i] -= pay; left -= pay;
    }
    rem.forEach((r, i) => { if (r <= 0.5 && done[i] === null) done[i] = m; });
    if (done.every((d) => d !== null)) break;
  }
  return done;
}

export function planGoals(goals: GoalRow[], budget: number, today: string, opts: { monthlyIncome?: number; expectedRaisePct?: number } = {}): GoalsPlan {
  const base = goals.map((g) => {
    const kind: "one_time" | "recurring" = g.kind === "recurring" ? "recurring" : "one_time";
    const nextDue = nextDueDate({ ...g, kind }, today);
    const monthsLeft = Math.max(1, monthsUntil(today, nextDue));
    const remaining = Math.max(0, g.target - (g.saved || 0));
    const req = requiredMonthly(remaining, monthsLeft);
    const yearlyCost = kind === "recurring" && g.repeat_months ? Math.round((g.target * 12) / Math.max(1, g.repeat_months)) : g.target;
    return { g, kind, priority: clampP(g.priority), nextDue, monthsLeft, remaining, req, yearlyCost };
  });
  // priority first, then earliest deadline
  const order = base.map((_, i) => i).sort((a, b) => base[a].priority - base[b].priority || t(base[a].nextDue) - t(base[b].nextDue));
  const sorted = order.map((i) => base[i]);

  const done = simulate(sorted.map((b) => ({ remaining: b.remaining, required: b.req })), () => budget);
  let left = budget;
  const items: GoalPlanItem[] = sorted.map((b, k) => {
    const alloc = Math.min(b.req, left); left -= alloc;
    const status: GoalPlanItem["status"] = b.remaining <= 0 ? "done" : alloc >= b.req ? "funded" : alloc > 0 ? "partial" : "unfunded";
    const dm = done[k];
    const projectedDate = dm === null ? null : addMonths(today, dm);
    const monthsLate = dm === null ? 999 : Math.max(0, dm - b.monthsLeft);
    const onTime = status === "done" || (dm !== null && dm <= b.monthsLeft);
    const levers: string[] = [];
    if (!onTime) {
      const gap = Math.max(0, b.req - alloc);
      if (projectedDate) levers.push(`Move the date to about ${projectedDate} and it fits your current budget.`);
      else levers.push("At your current budget this goal can't be reached within 15 years. Re-think the amount or the plan.");
      if (gap > 0) levers.push(`Or find ${inr(gap)} more per month (extra income or cuts elsewhere).`);
      const affordableTotal = (b.g.saved || 0) + alloc * b.monthsLeft;
      if (affordableTotal > 0 && affordableTotal < b.g.target) levers.push(`Or lower the cost to about ${inr(Math.round(affordableTotal / 100) * 100)} (${Math.round((1 - affordableTotal / b.g.target) * 100)}% less).`);
    }
    return { id: b.g.id, name: b.g.name, kind: b.kind, priority: b.priority, target: b.g.target, saved: b.g.saved || 0, nextDue: b.nextDue, monthsLeft: b.monthsLeft, remaining: b.remaining, requiredMonthly: b.req, allocated: alloc, status, projectedDate, monthsLate, onTime, yearlyCost: b.yearlyCost, levers };
  });

  const totalRequired = items.reduce((s, i) => s + i.requiredMonthly, 0);
  const questions: string[] = [];
  if (goals.length === 0) questions.push("What are you saving for? Add your first goal, for example a phone, laptop, semester fee or trip.");
  if (goals.length > 1 && goals.every((g) => !g.priority || g.priority === 2)) questions.push("Which goal matters most? Mark high, medium or low priority so I fund the important ones first.");
  const late = items.filter((i) => !i.onTime);
  if (late.length) questions.push(`Can any of these dates move: ${late.slice(0, 3).map((i) => i.name).join(", ")}? Flexible goals are the fastest fix.`);
  if (items.some((i) => i.kind === "one_time" && /fee|tuition|semester|sem\b/i.test(i.name))) questions.push("Is this a fee that repeats every semester? Switch it to a repeating goal and I'll plan each due date.");

  // What if income rises from next January?
  let raiseScenario: GoalsPlan["raiseScenario"] = null;
  if (opts.monthlyIncome && opts.monthlyIncome > 0 && items.length) {
    const raisePct = opts.expectedRaisePct && opts.expectedRaisePct > 0 ? opts.expectedRaisePct : 10;
    const extra = Math.round(opts.monthlyIncome * (raisePct / 100) * 0.5); // assume half of any raise goes to goals
    const start = Math.max(1, monthsUntil(today, nextJanuary(today)));
    const withRaise = simulate(sorted.map((b) => ({ remaining: b.remaining, required: b.req })), (m) => budget + (m >= start ? extra : 0));
    const changes = items.map((it, k) => ({ name: it.name, monthsEarlier: done[k] !== null && withRaise[k] !== null ? (done[k] as number) - (withRaise[k] as number) : 0 })).filter((c) => c.monthsEarlier > 0);
    raiseScenario = { raisePct, startsInMonths: start, extraPerMonth: extra, changes };
  }
  return { budget, totalRequired, shortfall: Math.max(0, totalRequired - budget), feasibleAll: totalRequired <= budget, items, questions, raiseScenario };
}

/** Plain-language ways to raise income. General guidance by work type, not guarantees. */
export function incomeIdeas(p: Pick<Profile, "employmentType" | "sector" | "profession" | "experienceYears">): string[] {
  const out: string[] = [];
  const emp = p.employmentType;
  if (emp === "salaried_private" || emp === "salaried_govt") {
    out.push("Ask for an appraisal conversation 2 to 3 months before review time, with a list of what you delivered and market pay for your role.");
    out.push(`Add one skill or certification that people in ${p.profession || "your role"} are paid more for. Employers often sponsor it.`);
    if (emp === "salaried_private") out.push("Compare offers from other companies every 18 to 24 months. Job switches are often the biggest single pay jump.");
    if (emp === "salaried_govt") out.push("Check for departmental exams, promotions and allowances you may be eligible for.");
  }
  if (emp === "freelancer" || emp === "self_employed") {
    out.push("Raise your rates for new clients first. Existing clients can follow after a few months.");
    out.push("Shift from one-off jobs to monthly retainers, which make income steadier.");
    out.push("Package your skill into a fixed-price offer so clients can say yes faster.");
  }
  if (emp === "business") {
    out.push("Review your best-margin product or service and push that. Look at the lowest-margin one critically.");
    out.push("Follow up on overdue customer payments: cash stuck in invoices is income you've already earned.");
  }
  if (emp === "student") {
    out.push("Part-time tutoring, internships or freelance work in your field build both income and a CV.");
    out.push("Look for scholarships and fee waivers: they reduce how much you need to save.");
  }
  if (emp === "homemaker" || emp === "retired") out.push("Consider a flexible home-based skill (tutoring, craft, consulting from past experience) for a small steady income.");
  out.push("A side income of even ₹3,000 to ₹5,000 a month, saved entirely toward goals, can shorten them by many months.");
  return out.slice(0, 5);
}

export const GOAL_PRESETS = [
  { label: "Phone / laptop / gadget", name: "New gadget", kind: "one_time", priority: 2, repeat_months: 0 },
  { label: "College fee every semester", name: "Semester fee", kind: "recurring", priority: 1, repeat_months: 6 },
  { label: "Yearly school or college fee", name: "Yearly fee", kind: "recurring", priority: 1, repeat_months: 12 },
  { label: "Trip", name: "Trip", kind: "one_time", priority: 3, repeat_months: 0 },
  { label: "Bike / car", name: "Vehicle", kind: "one_time", priority: 2, repeat_months: 0 },
  { label: "Home down payment", name: "Down payment", kind: "one_time", priority: 2, repeat_months: 0 },
  { label: "Wedding", name: "Wedding", kind: "one_time", priority: 1, repeat_months: 0 },
] as const;
