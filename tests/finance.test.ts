import { describe, it, expect } from "vitest";
import {
  normalizeProfile, validateProfile, emergencyFundPlan, monthlyPlan, insuranceGaps, sipFutureValue, sipRequired, goalPlan, xirr,
  categorize, parseDate, parseStatementCsv, parseSms, summarize, detectRecurring, upiLink, maskPII, rsi, sma, evaluateRule, portfolioStats, ageFromDob, budgetStatus,
} from "@/lib/finance";
import { isTradeAdviceRequest } from "@/lib/advisor";

const base = normalizeProfile({
  fullName: "Asha", dob: "1996-05-10", city: "Bengaluru", maritalStatus: "single", dependents: 0,
  employmentType: "salaried_private", profession: "Software Engineer", sector: "it_software",
  monthlyIncome: 100000, rent: 25000, emi: 0, essentials: 20000, liquidSavings: 45000, investments: 200000, healthInsurance: true, healthCover: 500000, payday: 1,
});

describe("profile", () => {
  it("validates required fields", () => {
    expect(validateProfile(base)).toEqual([]);
    expect(validateProfile({})).not.toEqual([]);
    expect(validateProfile({ ...base, sector: "nope" }).join()).toMatch(/sector/i);
    expect(validateProfile({ ...base, monthlyIncome: 0 }).join()).toMatch(/income/i);
  });
  it("clamps bad input", () => {
    const p = normalizeProfile({ monthlyIncome: -5, dependents: "x", payday: 99 });
    expect(p.monthlyIncome).toBe(0); expect(p.dependents).toBe(0); expect(p.payday).toBe(28);
  });
  it("computes age", () => expect(ageFromDob("2000-06-15", new Date("2026-06-14"))).toBe(25));
});

describe("emergency fund depends on profession and sector", () => {
  it("govt employee needs less than freelancer", () => {
    const govt = emergencyFundPlan({ ...base, employmentType: "salaried_govt", sector: "government" });
    const free = emergencyFundPlan({ ...base, employmentType: "freelancer", sector: "media_entertainment", incomeStability: "variable" });
    expect(govt.months).toBeLessThan(free.months);
    expect(govt.months).toBeGreaterThanOrEqual(3);
    expect(free.months).toBeLessThanOrEqual(12);
  });
  it("dependents and no health insurance raise the target", () => {
    const a = emergencyFundPlan(base);
    const b = emergencyFundPlan({ ...base, dependents: 2, healthInsurance: false });
    expect(b.months).toBeGreaterThan(a.months);
  });
  it("target = months x essentials, gap and tiers add up", () => {
    const e = emergencyFundPlan(base);
    expect(e.essentialMonthly).toBe(45000);
    expect(e.target).toBe(e.months * 45000);
    expect(e.gap).toBe(Math.max(0, e.target - 45000));
    expect(Math.round(e.tiers.reduce((s, t) => s + t.amount, 0))).toBe(Math.round(e.target));
  });
  it("fully funded needs no contribution", () => {
    const e = emergencyFundPlan({ ...base, liquidSavings: 10_000_000 });
    expect(e.gap).toBe(0); expect(e.suggestedMonthly).toBe(0); expect(e.fundedPct).toBe(100);
  });
});

describe("monthly plan", () => {
  it("allocations never exceed surplus", () => {
    const p = monthlyPlan(base);
    const used = p.emergency + p.insurance + p.debtPrepay + p.invest + p.wants;
    expect(used).toBeLessThanOrEqual(p.surplus + 1);
  });
  it("warns when essentials exceed income", () => {
    const p = monthlyPlan({ ...base, rent: 90000 });
    expect(p.warnings.join()).toMatch(/exceed/);
    expect(p.invest).toBe(0);
  });
  it("holds off SIPs until one month cash is saved", () => {
    const p = monthlyPlan({ ...base, liquidSavings: 1000 });
    expect(p.invest).toBe(0);
  });
  it("flags high EMI ratio", () => {
    expect(monthlyPlan({ ...base, emi: 50000 }).warnings.join()).toMatch(/EMI/);
  });
});

describe("insurance", () => {
  it("recommends term cover only with dependents/debts", () => {
    expect(insuranceGaps(base)[1].recommended).toBe(0);
    const fam = insuranceGaps({ ...base, dependents: 2, maritalStatus: "married" });
    expect(fam[1].recommended).toBeGreaterThan(0);
    expect(fam[0].recommended).toBeGreaterThan(insuranceGaps(base)[0].recommended - 1);
  });
});

describe("sip maths", () => {
  it("future value at 12% for 10y matches known figure", () => {
    expect(sipFutureValue(10000, 12, 10)).toBeGreaterThan(2_300_000);
    expect(sipFutureValue(10000, 12, 10)).toBeLessThan(2_330_000);
  });
  it("required sip inverts future value", () => {
    const sip = sipRequired(5_000_000, 12, 15);
    expect(sipFutureValue(sip, 12, 15)).toBeGreaterThanOrEqual(5_000_000);
    expect(sipFutureValue(sip - 100, 12, 15)).toBeLessThan(5_000_000);
  });
  it("step-up reduces required sip", () => expect(sipRequired(5e6, 12, 15, 10)).toBeLessThan(sipRequired(5e6, 12, 15, 0)));
  it("goal plan", () => {
    const g = goalPlan(120000, 0, "2027-12-14", 0, new Date("2026-12-14"));
    expect(g.monthsLeft).toBe(12); expect(g.monthly).toBe(10000);
  });
  it("xirr", () => {
    const x = xirr([{ date: "2024-01-01", amount: -1000 }, { date: "2025-01-01", amount: 1100 }]);
    expect(x).toBeGreaterThan(0.099); expect(x).toBeLessThan(0.101);
    expect(xirr([{ date: "2024-01-01", amount: -1000 }])).toBeNull();
  });
});

describe("categorise + parsing", () => {
  it("categorises", () => {
    expect(categorize("UPI-ZOMATO-123")).toBe("Food & Dining");
    expect(categorize("Netflix.com")).toBe("Entertainment");
    expect(categorize("ACME PAYROLL", "income")).toBe("Salary");
    expect(categorize("random shop")).toBe("Other");
  });
  it("parses Indian dates", () => {
    expect(parseDate("05/12/2026")).toBe("2026-12-05");
    expect(parseDate("5 Dec 2026")).toBe("2026-12-05");
    expect(parseDate("31/02/2026")).toBeNull();
    expect(parseDate("garbage")).toBeNull();
  });
  it("parses debit/credit CSV", () => {
    const csv = `Date,Narration,Debit,Credit,Balance\n01/12/2026,UPI-SWIGGY-9988,450.50,,10000\n02/12/2026,SALARY ACME,,100000,110000\n03/12/2026,,10,,1\nbad,row,1,,`;
    const r = parseStatementCsv(csv);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ amount: 450.5, type: "expense", category: "Food & Dining" });
    expect(r.rows[1]).toMatchObject({ amount: 100000, type: "income", category: "Salary" });
    expect(r.skipped).toBe(2);
  });
  it("parses quoted CSV with commas in amount", () => {
    const r = parseStatementCsv(`Date,Description,Amount,Type\n2026-12-01,"Amazon, India","1,299.00",DR`);
    expect(r.rows[0].amount).toBe(1299);
    expect(r.rows[0].category).toBe("Shopping");
  });
  it("parses SMS", () => {
    const t = parseSms("Rs.1,250.00 debited from A/c XX1234 on 05-12-26 to VPA swiggy@icici. UPI Ref 123", new Date("2026-12-14"));
    expect(t).toMatchObject({ amount: 1250, type: "expense" });
    const c = parseSms("INR 50,000 credited to your account. Salary", new Date("2026-12-14"));
    expect(c).toMatchObject({ amount: 50000, type: "income" });
    expect(parseSms("Your OTP is 123456")).toBeNull();
  });
});

describe("analytics", () => {
  const mk = (date: string, amount: number, merchant: string, category = "Other") => ({ date, amount, merchant, category, type: "expense" as const });
  it("summarises and ignores transfers", () => {
    const s = summarize([mk("2026-12-01", 100, "A", "Groceries"), mk("2026-12-02", 50, "B", "Transfers"), mk("2026-11-02", 70, "C")], "2026-12");
    expect(s.totalSpend).toBe(100); expect(s.needs).toBe(100);
  });
  it("detects monthly recurring subscriptions", () => {
    const r = detectRecurring(["2026-09-05", "2026-10-05", "2026-11-05", "2026-12-05"].map((d) => mk(d, 199, "Netflix", "Entertainment")));
    expect(r).toHaveLength(1); expect(r[0].amount).toBe(199);
    expect(detectRecurring([mk("2026-09-05", 100, "X"), mk("2026-09-20", 900, "X"), mk("2026-12-01", 5, "X")])).toHaveLength(0);
  });
  it("budget status", () => {
    const s = budgetStatus({ Food: 900 }, [{ category: "Food", limit: 1000 }], 10, 30);
    expect(s[0].status).toBe("at-risk");
  });
});

describe("safety + payments", () => {
  it("builds valid UPI link and rejects bad input", () => {
    expect(upiLink({ vpa: "shop@okaxis", name: "Shop", amount: 10 })).toBe("upi://pay?pa=shop%40okaxis&pn=Shop&am=10.00&cu=INR");
    expect(() => upiLink({ vpa: "bad", name: "x", amount: 10 })).toThrow();
    expect(() => upiLink({ vpa: "a@b", name: "x", amount: -1 })).toThrow();
  });
  it("masks PII", () => {
    const m = maskPII("pay 9876543210 a/c 123456789012 to me@gmail.com ABCDE1234F raj@okicici");
    expect(m).not.toMatch(/9876543210|123456789012|me@gmail|ABCDE1234F|raj@okicici/);
  });
  it("refuses stock tips", () => {
    expect(isTradeAdviceRequest("Which stock should I buy now?")).toBe(true);
    expect(isTradeAdviceRequest("Should I sell my Reliance shares?")).toBe(true);
    expect(isTradeAdviceRequest("Can I afford a 40k phone?")).toBe(false);
  });
});

describe("technicals", () => {
  it("rsi is 100 for rising and low for falling", () => {
    const up = Array.from({ length: 30 }, (_, i) => 100 + i);
    const down = Array.from({ length: 30 }, (_, i) => 100 - i);
    expect(rsi(up)).toBe(100); expect(rsi(down)!).toBeLessThan(5); expect(rsi([1, 2])).toBeNull();
    expect(sma([1, 2, 3, 4], 2)).toBe(3.5);
  });
  it("evaluates rules (AND)", () => {
    const m = { price: 90, rsi: 25, sma200: 100 } as any;
    expect(evaluateRule([{ metric: "rsi", op: "<", value: 30 }, { metric: "price", op: "<", value: 95 }], m).matched).toBe(true);
    expect(evaluateRule([{ metric: "rsi", op: "<", value: 20 }], m).matched).toBe(false);
    expect(evaluateRule([{ metric: "sma50", op: ">", value: 1 }], m).matched).toBe(false);
  });
  it("flags concentration", () => {
    const p = portfolioStats([{ symbol: "A", qty: 10, avgPrice: 100, lastPrice: 150 }, { symbol: "B", qty: 1, avgPrice: 100, lastPrice: 100 }]);
    expect(p.pnl).toBe(500); expect(p.warnings[0]).toMatch(/A is/);
  });
});
