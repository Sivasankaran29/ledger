import { EMPLOYMENT_TYPES, SECTORS, NEEDS, SKIP_CATS } from "./catalog";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */
export type Profile = {
  fullName: string;
  dob: string; // YYYY-MM-DD
  city: string;
  state: string;
  maritalStatus: "single" | "married" | "divorced" | "widowed";
  dependents: number;
  employmentType: string;
  profession: string;
  sector: string;
  experienceYears: number;
  monthlyIncome: number;
  otherIncome: number;
  incomeStability: "fixed" | "variable";
  rent: number;
  emi: number;
  essentials: number; // groceries/utilities/transport etc
  liquidSavings: number;
  investments: number;
  totalDebt: number;
  healthInsurance: boolean;
  healthCover: number;
  termInsurance: boolean;
  termCover: number;
  riskTolerance: "low" | "medium" | "high";
  goals: string[];
  payday: number;
};

export type Txn = {
  id?: number;
  date: string; // YYYY-MM-DD
  amount: number; // always positive
  type: "expense" | "income";
  category: string;
  merchant: string;
  note?: string;
  method?: string;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function ageFromDob(dob: string, now = new Date()): number {
  const d = new Date(dob);
  if (isNaN(d.getTime())) return 30;
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return clamp(age, 0, 120);
}

export function inr(n: number): string {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n || 0);
}

/* ------------------------------------------------------------------ */
/* Profile validation                                                  */
/* ------------------------------------------------------------------ */
export function validateProfile(p: Partial<Profile>): string[] {
  const e: string[] = [];
  if (!p.fullName?.trim()) e.push("Full name is required");
  if (!p.dob || isNaN(new Date(p.dob).getTime())) e.push("Valid date of birth is required");
  else {
    const a = ageFromDob(p.dob);
    if (a < 16 || a > 100) e.push("Age must be between 16 and 100");
  }
  if (!p.employmentType || !EMPLOYMENT_TYPES.some((t) => t.id === p.employmentType)) e.push("Select your employment type");
  if (!p.sector || !SECTORS.some((s) => s.id === p.sector)) e.push("Select your sector");
  if (!p.profession?.trim()) e.push("Profession / job title is required");
  if (!(Number(p.monthlyIncome) >= 0)) e.push("Monthly income must be a number");
  if (!(Number(p.dependents) >= 0)) e.push("Dependents must be 0 or more");
  for (const k of ["rent", "emi", "essentials", "liquidSavings", "investments", "totalDebt", "otherIncome"] as const) {
    if (p[k] !== undefined && !(Number(p[k]) >= 0)) e.push(`${k} cannot be negative`);
  }
  if (p.employmentType && p.employmentType !== "student" && p.employmentType !== "homemaker" && p.employmentType !== "retired" && !(Number(p.monthlyIncome) > 0))
    e.push("Monthly income must be greater than 0");
  return e;
}

export function normalizeProfile(raw: any): Profile {
  const n = (v: any) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0);
  return {
    fullName: String(raw.fullName ?? "").trim(),
    dob: String(raw.dob ?? ""),
    city: String(raw.city ?? "").trim(),
    state: String(raw.state ?? "").trim(),
    maritalStatus: ["single", "married", "divorced", "widowed"].includes(raw.maritalStatus) ? raw.maritalStatus : "single",
    dependents: Math.floor(n(raw.dependents)),
    employmentType: String(raw.employmentType ?? ""),
    profession: String(raw.profession ?? "").trim(),
    sector: String(raw.sector ?? ""),
    experienceYears: n(raw.experienceYears),
    monthlyIncome: n(raw.monthlyIncome),
    otherIncome: n(raw.otherIncome),
    incomeStability: raw.incomeStability === "variable" ? "variable" : "fixed",
    rent: n(raw.rent),
    emi: n(raw.emi),
    essentials: n(raw.essentials),
    liquidSavings: n(raw.liquidSavings),
    investments: n(raw.investments),
    totalDebt: n(raw.totalDebt),
    healthInsurance: !!raw.healthInsurance,
    healthCover: n(raw.healthCover),
    termInsurance: !!raw.termInsurance,
    termCover: n(raw.termCover),
    riskTolerance: ["low", "medium", "high"].includes(raw.riskTolerance) ? raw.riskTolerance : "medium",
    goals: Array.isArray(raw.goals) ? raw.goals.map(String).slice(0, 10) : [],
    payday: clamp(Math.floor(n(raw.payday)) || 1, 1, 28),
  };
}

/* ------------------------------------------------------------------ */
/* Core profile maths                                                  */
/* ------------------------------------------------------------------ */
export function totalIncome(p: Profile) {
  return p.monthlyIncome + p.otherIncome;
}
export function essentialMonthly(p: Profile) {
  return p.rent + p.emi + p.essentials;
}
export function debtToIncome(p: Profile) {
  const inc = totalIncome(p);
  return inc > 0 ? p.emi / inc : 0;
}

/* ------------------------------------------------------------------ */
/* Emergency fund plan                                                 */
/* ------------------------------------------------------------------ */
export type EmergencyPlan = {
  months: number;
  reasons: string[];
  essentialMonthly: number;
  target: number;
  current: number;
  gap: number;
  fundedPct: number;
  suggestedMonthly: number;
  timelines: { months: number; monthly: number }[];
  monthsToFillAtSuggested: number | null;
  tiers: { name: string; share: number; amount: number; where: string }[];
};

export function emergencyFundPlan(p: Profile, existingOverride?: number): EmergencyPlan {
  const emp = EMPLOYMENT_TYPES.find((t) => t.id === p.employmentType);
  const sec = SECTORS.find((s) => s.id === p.sector);
  const reasons: string[] = [];
  let months: number = emp?.baseMonths ?? 6;
  reasons.push(`${emp?.label ?? "Your employment type"}: base ${months} months`);
  if (sec && sec.adj !== 0) {
    months += sec.adj;
    reasons.push(`${sec.label} (${sec.risk} job-risk sector): ${sec.adj > 0 ? "+" : ""}${sec.adj} month${Math.abs(sec.adj) === 1 ? "" : "s"}`);
  }
  if (p.incomeStability === "variable" && !["freelancer", "business", "self_employed"].includes(p.employmentType)) {
    months += 1;
    reasons.push("Variable income: +1 month");
  }
  const dep = Math.min(p.dependents, 4);
  if (dep > 0) {
    months += dep * 0.5;
    reasons.push(`${p.dependents} dependent${p.dependents === 1 ? "" : "s"}: +${dep * 0.5} months`);
  }
  if (!p.healthInsurance) {
    months += 1;
    reasons.push("No health insurance: +1 month");
  }
  if (p.maritalStatus === "married" && totalIncome(p) === p.monthlyIncome && dep > 0) {
    months += 0; // single-earner flag handled by dependents already
  }
  months = clamp(Math.round(months), 3, 12);
  reasons.push(`Recommended cover: ${months} months of essential expenses`);

  const ess = Math.max(essentialMonthly(p), 0);
  const target = r2(ess * months);
  const current = existingOverride ?? p.liquidSavings;
  const gap = Math.max(0, r2(target - current));
  const fundedPct = target > 0 ? clamp(Math.round((current / target) * 100), 0, 100) : 100;

  const surplus = Math.max(0, totalIncome(p) - ess);
  // Put up to 50% of surplus on the emergency fund until it is full
  const suggestedMonthly = gap === 0 ? 0 : r2(Math.min(gap, Math.max(surplus * 0.5, Math.min(gap, ess * 0.1))));
  const timelines = [6, 12, 18, 24].map((m) => ({ months: m, monthly: gap > 0 ? Math.ceil(gap / m) : 0 }));
  const monthsToFillAtSuggested = gap === 0 ? 0 : suggestedMonthly > 0 ? Math.ceil(gap / suggestedMonthly) : null;

  const tiers = [
    { name: "Tier 1: Instant", share: 0.25, where: "Savings account / UPI-linked (1 month of expenses)" },
    { name: "Tier 2: Within 1 day", share: 0.45, where: "Liquid / overnight mutual fund or sweep-in FD" },
    { name: "Tier 3: Within 3 days", share: 0.3, where: "Short FD or ultra-short-duration fund" },
  ].map((t) => ({ ...t, amount: r2(target * t.share) }));

  return { months, reasons, essentialMonthly: ess, target, current, gap, fundedPct, suggestedMonthly, timelines, monthsToFillAtSuggested, tiers };
}

/* ------------------------------------------------------------------ */
/* Insurance gaps (rule-of-thumb education)                            */
/* ------------------------------------------------------------------ */
export type InsuranceCheck = { kind: string; recommended: number; current: number; gap: number; note: string };

export function insuranceGaps(p: Profile): InsuranceCheck[] {
  const family = p.maritalStatus === "married" || p.dependents > 0;
  const metro = /mumbai|delhi|bengaluru|bangalore|chennai|hyderabad|kolkata|pune|gurgaon|gurugram|noida/i.test(p.city);
  const healthRec = (family ? 1000000 : 500000) * (metro ? 1.5 : 1);
  const annual = totalIncome(p) * 12;
  const needsTerm = p.dependents > 0 || p.maritalStatus === "married" || p.totalDebt > 0;
  const termRec = needsTerm ? Math.max(0, Math.round((annual * 12 + p.totalDebt - p.investments - p.liquidSavings) / 100000) * 100000) : 0;
  const hCur = p.healthInsurance ? p.healthCover : 0;
  const tCur = p.termInsurance ? p.termCover : 0;
  return [
    {
      kind: "Health insurance",
      recommended: healthRec,
      current: hCur,
      gap: Math.max(0, healthRec - hCur),
      note: family ? "Family floater plus a super top-up is a common structure." : "Individual cover; top up as income grows.",
    },
    {
      kind: "Term life insurance",
      recommended: termRec,
      current: tCur,
      gap: Math.max(0, termRec - tCur),
      note: needsTerm ? "Rule of thumb: ~12x annual income plus debts, minus existing assets." : "Not needed yet: no dependents or debts.",
    },
  ];
}

/* ------------------------------------------------------------------ */
/* Allocation (rule of thumb)                                          */
/* ------------------------------------------------------------------ */
export function suggestedAllocation(p: Profile) {
  const age = ageFromDob(p.dob);
  const adj = p.riskTolerance === "low" ? -15 : p.riskTolerance === "high" ? 10 : 0;
  const equity = clamp(100 - age + adj, 20, 80);
  const gold = 10;
  const debt = 100 - equity - gold;
  return { age, equity, debt, gold };
}

/* ------------------------------------------------------------------ */
/* Monthly plan from profile                                           */
/* ------------------------------------------------------------------ */
export type MonthlyPlan = {
  income: number;
  needs: number;
  surplus: number;
  emergency: number;
  insurance: number;
  debtPrepay: number;
  invest: number;
  wants: number;
  savingsRate: number;
  warnings: string[];
  steps: string[];
};

export function monthlyPlan(p: Profile, ef: EmergencyPlan = emergencyFundPlan(p)): MonthlyPlan {
  const income = totalIncome(p);
  const needs = essentialMonthly(p);
  const surplus = r2(income - needs);
  const warnings: string[] = [];
  const steps: string[] = [];
  if (income <= 0) return { income, needs, surplus: 0, emergency: 0, insurance: 0, debtPrepay: 0, invest: 0, wants: 0, savingsRate: 0, warnings: ["Add your income to get a plan."], steps };
  if (surplus < 0) warnings.push(`Your essentials (${inr(needs)}) exceed your income (${inr(income)}). Reduce rent/EMI/essentials or raise income before investing.`);
  const dti = debtToIncome(p);
  if (dti > 0.4) warnings.push(`EMIs take ${(dti * 100).toFixed(0)}% of income (above the 40% comfort limit). Prioritise paying down debt.`);

  let left = Math.max(0, surplus);
  const emergency = Math.min(ef.suggestedMonthly, left);
  left -= emergency;
  if (emergency > 0) steps.push(`Move ${inr(emergency)} to your emergency fund on payday (day ${p.payday}).`);

  const gaps = insuranceGaps(p);
  const needIns = gaps.some((g) => g.gap > 0 && g.recommended > 0);
  const insurance = needIns ? Math.min(left, Math.round(income * 0.03)) : 0;
  left -= insurance;
  if (insurance > 0) steps.push(`Reserve about ${inr(insurance)}/month for insurance premiums to close cover gaps.`);

  const debtPrepay = dti > 0.3 && p.totalDebt > 0 ? Math.min(left, Math.round(left * 0.3)) : 0;
  left -= debtPrepay;
  if (debtPrepay > 0) steps.push(`Put ${inr(debtPrepay)} toward prepaying your highest-interest debt.`);

  // Hold investing until at least one month of emergency cover exists
  const oneMonth = ef.essentialMonthly;
  const canInvest = ef.current >= oneMonth;
  const invest = canInvest ? Math.round(left * 0.6) : 0;
  if (!canInvest && left > 0) steps.push("Build at least one month of expenses in cash before starting SIPs.");
  if (invest > 0) {
    const a = suggestedAllocation(p);
    steps.push(`Start/continue SIPs of ${inr(invest)}/month (rule-of-thumb mix: ${a.equity}% equity, ${a.debt}% debt, ${a.gold}% gold).`);
  }
  const wants = Math.max(0, r2(left - invest));
  const savingsRate = income > 0 ? Math.round(((emergency + insurance + debtPrepay + invest) / income) * 100) : 0;
  return { income, needs, surplus, emergency, insurance, debtPrepay, invest, wants, savingsRate, warnings, steps };
}

/* ------------------------------------------------------------------ */
/* SIP / compounding maths                                             */
/* ------------------------------------------------------------------ */
export function sipFutureValue(monthly: number, annualRatePct: number, years: number, stepUpPct = 0): number {
  const r = annualRatePct / 100 / 12;
  let fv = 0;
  let m = monthly;
  for (let y = 0; y < years; y++) {
    for (let i = 0; i < 12; i++) {
      fv = (fv + m) * (1 + r);
    }
    m *= 1 + stepUpPct / 100;
  }
  return r2(fv);
}

export function sipRequired(target: number, annualRatePct: number, years: number, stepUpPct = 0, existing = 0): number {
  const need = target - existing * Math.pow(1 + annualRatePct / 100, years);
  if (need <= 0) return 0;
  const unit = sipFutureValue(1, annualRatePct, years, stepUpPct);
  return unit > 0 ? Math.ceil(need / unit) : 0;
}

export function inflate(amount: number, inflationPct: number, years: number) {
  return r2(amount * Math.pow(1 + inflationPct / 100, years));
}

/** XIRR via Newton + bisection fallback. flows: [{date, amount}] negative = invested */
export function xirr(flows: { date: string; amount: number }[]): number | null {
  if (flows.length < 2) return null;
  const t0 = new Date(flows[0].date).getTime();
  const f = (rate: number) => flows.reduce((s, c) => s + c.amount / Math.pow(1 + rate, (new Date(c.date).getTime() - t0) / 31557600000), 0);
  if (!flows.some((c) => c.amount > 0) || !flows.some((c) => c.amount < 0)) return null;
  let lo = -0.99, hi = 10;
  if (f(lo) * f(hi) > 0) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (f(lo) * f(mid) <= 0) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

export function goalPlan(target: number, saved: number, targetDate: string, annualRatePct: number, now = new Date()) {
  const end = new Date(targetDate);
  const monthsLeft = Math.max(1, Math.round((end.getTime() - now.getTime()) / (30.4375 * 864e5)));
  const remaining = Math.max(0, target - saved);
  const r = annualRatePct / 100 / 12;
  const growth = Math.pow(1 + r, monthsLeft);
  const needAfterGrowth = Math.max(0, remaining - saved * (growth - 1));
  const monthly = r === 0 ? needAfterGrowth / monthsLeft : needAfterGrowth / (((growth - 1) / r) * (1 + r));
  return { monthsLeft, remaining, monthly: Math.ceil(monthly), pct: target > 0 ? clamp(Math.round((saved / target) * 100), 0, 100) : 0 };
}

/* ------------------------------------------------------------------ */
/* Categorisation                                                      */
/* ------------------------------------------------------------------ */
const RULES: [RegExp, string][] = [
  [/zomato|swiggy|restaurant|cafe|dominos|pizza|mcdonald|kfc|starbucks|eatery|biryani|dining|burger|bakery|hotel\s?(?!booking)/i, "Food & Dining"],
  [/bigbasket|blinkit|zepto|dmart|grofers|instamart|grocer|supermarket|reliance fresh|more retail|vegetable|milk/i, "Groceries"],
  [/rent|landlord|nobroker|housing society|maintenance charge/i, "Rent & Housing"],
  [/electricity|bescom|tneb|msedcl|water bill|gas bill|piped gas|broadband|airtel|jio|vodafone|vi prepaid|recharge|bsnl|act fibernet|dth|tata play|postpaid/i, "Utilities & Bills"],
  [/uber|ola|rapido|metro|irctc|fuel|petrol|diesel|hpcl|bpcl|iocl|indian oil|fastag|parking|redbus|namma/i, "Transport"],
  [/amazon|flipkart|myntra|ajio|nykaa|meesho|croma|decathlon|ikea|lifestyle|shoppers stop|reliance digital/i, "Shopping"],
  [/netflix|spotify|prime video|hotstar|disney|youtube premium|bookmyshow|pvr|inox|gaming|steam/i, "Entertainment"],
  [/subscription|icloud|google one|chatgpt|openai|adobe|microsoft 365|notion|github|linkedin premium/i, "Subscriptions"],
  [/pharmacy|apollo|medplus|1mg|pharmeasy|hospital|clinic|diagnostic|lab|dental|doctor|netmeds/i, "Health"],
  [/school|college|tuition|udemy|coursera|byju|unacademy|fees|exam|library/i, "Education"],
  [/makemytrip|goibibo|airbnb|oyo|indigo|air india|vistara|cleartrip|yatra|booking\.com|hotel booking|resort/i, "Travel"],
  [/emi|loan|hdfc ltd|bajaj fin|credit card payment|cc payment|home loan|car loan|personal loan/i, "EMI & Loans"],
  [/lic|insurance|premium|star health|hdfc ergo|icici lombard|max life|policybazaar|acko|digit/i, "Insurance"],
  [/sip|mutual fund|zerodha|groww|upstox|kuvera|coin|nps|ppf|mf|smallcase|indmoney|stock/i, "Investments"],
  [/salary|payroll|stipend/i, "Salary"],
  [/interest credit|dividend|refund|cashback|reversal/i, "Other Income"],
  [/self transfer|own account|to self|neft|imps|rtgs|upi transfer/i, "Transfers"],
];

export function categorize(text: string, type: "expense" | "income" = "expense"): string {
  const t = text || "";
  for (const [re, cat] of RULES) {
    if (re.test(t)) {
      if (type === "income" && !["Salary", "Other Income", "Transfers"].includes(cat)) continue;
      return cat;
    }
  }
  return type === "income" ? "Other Income" : "Other";
}

export function normalizeMerchant(s: string): string {
  return (s || "")
    .replace(/upi[-/ ]?/gi, "")
    .replace(/\b\d{6,}\b/g, "")
    .replace(/[^a-zA-Z0-9@. &-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
}

/* ------------------------------------------------------------------ */
/* Statement CSV + SMS parsing                                         */
/* ------------------------------------------------------------------ */
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

export function parseDate(s: string): string | null {
  s = (s || "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
  if (m) {
    let y = +m[3];
    if (y < 100) y += 2000;
    return iso(y, +m[2], +m[1]); // DD/MM/YYYY (Indian convention)
  }
  m = s.match(/^(\d{1,2})[ \-]([A-Za-z]{3})[a-z]*[ \-,]*(\d{2,4})/);
  if (m && MONTHS[m[2].toLowerCase()]) {
    let y = +m[3];
    if (y < 100) y += 2000;
    return iso(y, MONTHS[m[2].toLowerCase()], +m[1]);
  }
  return null;
}
function iso(y: number, mo: number, d: number): string | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1) return null;
  return dt.toISOString().slice(0, 10);
}

export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

const num = (s: string | undefined) => {
  if (!s) return 0;
  const v = parseFloat(s.replace(/[₹,\sA-Za-z]/g, ""));
  return Number.isFinite(v) ? Math.abs(v) : 0;
};

export function parseStatementCsv(text: string): { rows: Txn[]; skipped: number } {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], skipped: 0 };
  // find header row
  let hi = lines.findIndex((l) => /date/i.test(l) && /(debit|credit|amount|withdraw|deposit)/i.test(l));
  if (hi < 0) hi = 0;
  const head = splitCsvLine(lines[hi]).map((h) => h.toLowerCase());
  const col = (re: RegExp) => head.findIndex((h) => re.test(h));
  const cDate = col(/date/);
  const cDesc = col(/narration|description|particulars|details|remarks|merchant/);
  const cDebit = col(/debit|withdraw/);
  const cCredit = col(/credit|deposit/);
  const cAmt = col(/^amount|amount$|txn amount/);
  const cType = col(/type|dr\/cr|cr\/dr/);
  const rows: Txn[] = [];
  let skipped = 0;
  for (const line of lines.slice(hi + 1)) {
    const c = splitCsvLine(line);
    const date = parseDate(c[cDate] ?? "");
    const desc = (c[cDesc >= 0 ? cDesc : 1] ?? "").trim();
    let amount = 0;
    let type: "expense" | "income" = "expense";
    if (cDebit >= 0 || cCredit >= 0) {
      const d = num(c[cDebit]);
      const cr = num(c[cCredit]);
      if (d > 0) { amount = d; type = "expense"; }
      else if (cr > 0) { amount = cr; type = "income"; }
    } else if (cAmt >= 0) {
      const raw = c[cAmt] ?? "";
      amount = num(raw);
      const t = (cType >= 0 ? c[cType] : "").toLowerCase();
      if (/cr|credit|income/.test(t) || (!t && !/-|dr/i.test(raw) && false)) type = "income";
      else if (/^-/.test(raw.trim()) || /dr|debit/.test(t)) type = "expense";
      else if (cType < 0 && !/^-/.test(raw.trim())) type = "expense";
    }
    if (!date || amount <= 0 || !desc) { skipped++; continue; }
    const merchant = normalizeMerchant(desc) || desc.slice(0, 40);
    rows.push({ date, amount: r2(amount), type, merchant, category: categorize(desc, type), note: desc.slice(0, 200), method: /upi/i.test(desc) ? "UPI" : /card|pos/i.test(desc) ? "Card" : "Bank" });
  }
  return { rows, skipped };
}

export function parseSms(text: string, today = new Date()): Txn | null {
  const t = text.replace(/\s+/g, " ");
  const amt = t.match(/(?:rs\.?|inr|₹)\s?([\d,]+(?:\.\d{1,2})?)/i);
  if (!amt) return null;
  const amount = parseFloat(amt[1].replace(/,/g, ""));
  if (!(amount > 0)) return null;
  const isDebit = /debited|spent|paid|purchase|withdrawn|sent|payment of/i.test(t);
  const isCredit = /credited|received|deposited|refund/i.test(t);
  if (!isDebit && !isCredit) return null;
  const type: "expense" | "income" = isDebit && !(isCredit && !/debited|spent/i.test(t)) ? "expense" : "income";
  let merchant = "";
  const m1 = t.match(/(?:to|at|towards|info:?|vpa)\s+([A-Za-z0-9@.&' _-]{3,40}?)(?:\s+(?:on|ref|upi|via|using|avl|bal|\.|,)|$)/i);
  if (m1) merchant = m1[1].trim();
  const dm = t.match(/(\d{1,2}[-\/][A-Za-z0-9]{2,3}[-\/]\d{2,4})/);
  const date = (dm && parseDate(dm[1].replace(/(\d{1,2})-([A-Za-z]{3})-(\d{2,4})/, "$1 $2 $3"))) || today.toISOString().slice(0, 10);
  merchant = normalizeMerchant(merchant) || (type === "income" ? "Credit" : "Unknown");
  return { date, amount: r2(amount), type, merchant, category: categorize(`${merchant} ${t}`, type), note: text.slice(0, 200), method: /upi|vpa/i.test(t) ? "UPI" : /card/i.test(t) ? "Card" : "Bank" };
}

/* ------------------------------------------------------------------ */
/* Summaries, budgets, recurring                                       */
/* ------------------------------------------------------------------ */
export function monthKey(d: string) { return d.slice(0, 7); }

export function summarize(txns: Txn[], month: string) {
  const inMonth = txns.filter((t) => monthKey(t.date) === month);
  const spend = inMonth.filter((t) => t.type === "expense" && !SKIP_CATS.has(t.category));
  const income = inMonth.filter((t) => t.type === "income" && t.category !== "Transfers");
  const byCat: Record<string, number> = {};
  const byMerchant: Record<string, number> = {};
  for (const t of spend) {
    byCat[t.category] = r2((byCat[t.category] || 0) + t.amount);
    byMerchant[t.merchant] = r2((byMerchant[t.merchant] || 0) + t.amount);
  }
  const totalSpend = r2(spend.reduce((s, t) => s + t.amount, 0));
  const totalIncome = r2(income.reduce((s, t) => s + t.amount, 0));
  const needs = r2(spend.filter((t) => NEEDS.has(t.category)).reduce((s, t) => s + t.amount, 0));
  const invested = r2(spend.filter((t) => t.category === "Investments").reduce((s, t) => s + t.amount, 0));
  const topMerchants = Object.entries(byMerchant).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, amount]) => ({ name, amount }));
  const categories = Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([name, amount]) => ({ name, amount }));
  return { month, totalSpend, totalIncome, net: r2(totalIncome - totalSpend), needs, wants: r2(totalSpend - needs - invested), invested, categories, topMerchants, count: spend.length };
}

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

export function monthlyTrend(txns: Txn[], endMonth: string, n = 6) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const m = shiftMonth(endMonth, -i);
    const s = summarize(txns, m);
    out.push({ month: m, spend: s.totalSpend, income: s.totalIncome });
  }
  return out;
}

export function categoryChanges(txns: Txn[], month: string) {
  const cur = summarize(txns, month);
  const prev = summarize(txns, shiftMonth(month, -1));
  const pm = new Map(prev.categories.map((c) => [c.name, c.amount]));
  return cur.categories
    .map((c) => ({ name: c.name, now: c.amount, before: pm.get(c.name) || 0, delta: r2(c.amount - (pm.get(c.name) || 0)) }))
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
}

export function budgetStatus(spendByCat: Record<string, number>, budgets: { category: string; limit: number }[], dayOfMonth: number, daysInMonth: number) {
  return budgets.map((b) => {
    const spent = spendByCat[b.category] || 0;
    const pct = b.limit > 0 ? spent / b.limit : 0;
    const projected = dayOfMonth > 0 ? (spent / dayOfMonth) * daysInMonth : spent;
    return { category: b.category, limit: b.limit, spent, pct, projected: r2(projected), status: pct >= 1 ? "over" : projected > b.limit ? "at-risk" : "ok" } as const;
  });
}

export function safeToSpend(plan: { wants: number }, wantsSpentSoFar: number, dayOfMonth: number, daysInMonth: number) {
  const remaining = plan.wants - wantsSpentSoFar;
  const daysLeft = Math.max(1, daysInMonth - dayOfMonth + 1);
  return { remaining: r2(remaining), perDay: r2(Math.max(0, remaining) / daysLeft), daysLeft };
}

export function suggestBudgets(txns: Txn[], endMonth: string, months = 3) {
  const totals: Record<string, number> = {};
  const seen: Record<string, number> = {};
  for (let i = 1; i <= months; i++) {
    const s = summarize(txns, shiftMonth(endMonth, -i));
    if (s.count === 0) continue;
    for (const c of s.categories) { totals[c.name] = (totals[c.name] || 0) + c.amount; }
    seen.n = (seen.n || 0) + 1;
  }
  const n = seen.n || 0;
  if (!n) return [];
  return Object.entries(totals).map(([category, t]) => ({ category, limit: Math.round(((t / n) * (NEEDS.has(category) ? 1.05 : 0.95)) / 100) * 100 })).filter((b) => b.limit > 0).sort((a, b) => b.limit - a.limit);
}

export type Recurring = { merchant: string; amount: number; every: number; count: number; last: string; next: string; category: string; changed: boolean };

export function detectRecurring(txns: Txn[]): Recurring[] {
  const groups = new Map<string, Txn[]>();
  for (const t of txns) {
    if (t.type !== "expense") continue;
    const k = normalizeMerchant(t.merchant).toLowerCase();
    if (!k) continue;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(t);
  }
  const out: Recurring[] = [];
  for (const [, list] of groups) {
    if (list.length < 3) continue;
    list.sort((a, b) => a.date.localeCompare(b.date));
    const gaps: number[] = [];
    for (let i = 1; i < list.length; i++) gaps.push((new Date(list[i].date).getTime() - new Date(list[i - 1].date).getTime()) / 864e5);
    const avg = gaps.reduce((s, g) => s + g, 0) / gaps.length;
    const monthly = avg >= 26 && avg <= 35 && gaps.every((g) => g >= 20 && g <= 40);
    const weekly = avg >= 6 && avg <= 8 && gaps.every((g) => g >= 5 && g <= 9);
    if (!monthly && !weekly) continue;
    const amts = list.map((t) => t.amount);
    const med = [...amts].sort((a, b) => a - b)[Math.floor(amts.length / 2)];
    if (!amts.every((a) => Math.abs(a - med) / med <= 0.25)) continue;
    const last = list[list.length - 1];
    const every = monthly ? 30 : 7;
    const next = new Date(new Date(last.date).getTime() + every * 864e5).toISOString().slice(0, 10);
    const prevAmt = list[list.length - 2].amount;
    out.push({ merchant: last.merchant, amount: last.amount, every, count: list.length, last: last.date, next, category: last.category, changed: Math.abs(last.amount - prevAmt) / prevAmt > 0.05 });
  }
  return out.sort((a, b) => b.amount - a.amount);
}

export function findAnomalies(txns: Txn[], month: string) {
  const hist = txns.filter((t) => t.type === "expense" && monthKey(t.date) < month && !SKIP_CATS.has(t.category));
  const byCat = new Map<string, number[]>();
  for (const t of hist) (byCat.get(t.category) ?? byCat.set(t.category, []).get(t.category)!).push(t.amount);
  const flagged: Txn[] = [];
  const dupes = new Map<string, number>();
  for (const t of txns.filter((x) => x.type === "expense" && monthKey(x.date) === month && !SKIP_CATS.has(x.category))) {
    const arr = byCat.get(t.category);
    if (arr && arr.length >= 5) {
      const mean = arr.reduce((s, v) => s + v, 0) / arr.length;
      const sd = Math.sqrt(arr.reduce((s, v) => s + (v - mean) ** 2, 0) / arr.length);
      if (t.amount > mean + 3 * sd && t.amount > mean * 2) flagged.push(t);
    }
    const key = `${t.date}|${t.amount}|${t.merchant}`;
    dupes.set(key, (dupes.get(key) || 0) + 1);
  }
  const duplicates = [...dupes.entries()].filter(([, n]) => n > 1).map(([k]) => k);
  return { unusual: flagged, duplicates };
}

/* ------------------------------------------------------------------ */
/* UPI deep link + masking                                             */
/* ------------------------------------------------------------------ */
export function upiLink(opts: { vpa: string; name: string; amount: number; note?: string }) {
  if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(opts.vpa)) throw new Error("Invalid UPI ID (expected name@bank)");
  if (!(opts.amount > 0) || opts.amount > 1000000) throw new Error("Amount must be between 0.01 and 10,00,000");
  const q = new URLSearchParams({ pa: opts.vpa, pn: opts.name || opts.vpa, am: opts.amount.toFixed(2), cu: "INR" });
  if (opts.note) q.set("tn", opts.note.slice(0, 50));
  return `upi://pay?${q.toString()}`;
}

/** Strip identifiers before anything is sent to a third-party LLM. */
export function maskPII(s: string): string {
  return s
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[email]")
    .replace(/\b[\w.-]{2,}@[a-z]{2,}\b/gi, "[upi]")
    .replace(/\b\d{9,18}\b/g, (m) => "X".repeat(m.length - 4) + m.slice(-4))
    .replace(/\b[6-9]\d{9}\b/g, "[phone]")
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, "[pan]");
}

/* ------------------------------------------------------------------ */
/* Technical indicators + user rules                                   */
/* ------------------------------------------------------------------ */
export function sma(values: number[], n: number): number | null {
  if (values.length < n) return null;
  const s = values.slice(-n);
  return s.reduce((a, b) => a + b, 0) / n;
}

export function rsi(values: number[], n = 14): number | null {
  if (values.length <= n) return null;
  let gain = 0, loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = values[i] - values[i - 1];
    if (d >= 0) gain += d; else loss -= d;
  }
  gain /= n; loss /= n;
  for (let i = n + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    gain = (gain * (n - 1) + Math.max(d, 0)) / n;
    loss = (loss * (n - 1) + Math.max(-d, 0)) / n;
  }
  if (loss === 0) return 100;
  return 100 - 100 / (1 + gain / loss);
}

export type RuleCond = { metric: "price" | "rsi" | "sma50" | "sma200" | "drop_from_high" | "weight"; op: "<" | ">"; value: number };

export function computeMetrics(closes: number[], weightPct = 0) {
  const price = closes[closes.length - 1];
  const high = Math.max(...closes.slice(-252));
  return {
    price,
    rsi: rsi(closes),
    sma50: sma(closes, 50),
    sma200: sma(closes, 200),
    drop_from_high: high > 0 ? ((high - price) / high) * 100 : 0,
    weight: weightPct,
  } as Record<RuleCond["metric"], number | null>;
}

export function evaluateRule(conds: RuleCond[], metrics: Record<string, number | null>): { matched: boolean; detail: string[] } {
  const detail: string[] = [];
  let all = conds.length > 0;
  for (const c of conds) {
    const v = metrics[c.metric];
    const ok = v != null && (c.op === "<" ? v < c.value : v > c.value);
    if (!ok) all = false;
    detail.push(`${c.metric} ${v == null ? "n/a" : v.toFixed(2)} ${c.op} ${c.value}: ${ok ? "yes" : "no"}`);
  }
  return { matched: all, detail };
}

export function portfolioStats(holdings: { symbol: string; qty: number; avgPrice: number; lastPrice: number }[]) {
  const rows = holdings.map((h) => {
    const invested = h.qty * h.avgPrice;
    const value = h.qty * (h.lastPrice || h.avgPrice);
    return { ...h, invested: r2(invested), value: r2(value), pnl: r2(value - invested), pnlPct: invested > 0 ? r2(((value - invested) / invested) * 100) : 0 };
  });
  const total = rows.reduce((s, r) => s + r.value, 0);
  const invested = rows.reduce((s, r) => s + r.invested, 0);
  const withW = rows.map((r) => ({ ...r, weight: total > 0 ? r2((r.value / total) * 100) : 0 }));
  const warnings = withW.filter((r) => r.weight > 20).map((r) => `${r.symbol} is ${r.weight}% of your portfolio (above 20% concentration limit).`);
  return { rows: withW, total: r2(total), invested: r2(invested), pnl: r2(total - invested), pnlPct: invested > 0 ? r2(((total - invested) / invested) * 100) : 0, warnings };
}
