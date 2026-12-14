import { inr, type Profile } from "./finance";

export type Answers = Record<string, number | string | boolean>;
export type Question = {
  id: string; section: string; ask: string; why: string; weight: number;
  type: "number" | "choice" | "bool"; unit?: "₹" | "%"; min?: number; max?: number;
  options?: { value: string; label: string; score?: number }[];
};

export const QUESTIONS: Question[] = [
  { id: "expectedRaisePct", section: "Income outlook", ask: "How much of a raise do you expect at your next appraisal or yearly review?", why: "I use it to show how much sooner you'd reach your goals if your income grows.", weight: 8, type: "number", unit: "%", min: 0, max: 200 },
  { id: "annualBonus", section: "Income outlook", ask: "Do you get a yearly bonus or other lump sum? How much (₹ per year, 0 if none)?", why: "Lump sums can pay big goals without squeezing your monthly budget.", weight: 5, type: "number", unit: "₹", min: 0, max: 1e9 },
  { id: "loanRate", section: "Loans", ask: "What is the highest interest rate (% per year) you pay on any loan or credit card? Enter 0 if you have none.", why: "Paying off a loan that costs more than your investments earn is often the best 'return' you can get.", weight: 9, type: "number", unit: "%", min: 0, max: 100 },
  { id: "cardRevolve", section: "Loans", ask: "Do you carry a credit-card balance from month to month?", why: "Card interest is usually far higher than any investment return, so I'd put it first.", weight: 7, type: "bool" },
  { id: "taxRegime", section: "Tax", ask: "Which income-tax regime do you file under?", why: "It decides whether investments like ELSS, PPF or EPF reduce your tax.", weight: 6, type: "choice", options: [{ value: "new", label: "New regime" }, { value: "old", label: "Old regime" }, { value: "unsure", label: "Not sure" }] },
  { id: "section80C", section: "Tax", ask: "How much have you used of the ₹1.5 lakh Section 80C limit this year (₹)? Enter 0 if unsure.", why: "Unused room can lower your tax if you're on the old regime.", weight: 4, type: "number", unit: "₹", min: 0, max: 1e7 },
  { id: "employerCover", section: "Protection", ask: "Does your employer give you health insurance?", why: "Employer cover can end when you change jobs, so I check whether you need your own.", weight: 5, type: "bool" },
  { id: "riskReaction", section: "Risk comfort", ask: "Imagine your investments drop 20% in a few months. What would you most likely do?", why: "Your real reaction to losses matters more than what you say you can handle.", weight: 9, type: "choice", options: [{ value: "sell_all", label: "Sell everything to stop the loss", score: 0 }, { value: "sell_some", label: "Sell some to feel safer", score: 1 }, { value: "hold", label: "Hold and wait", score: 2 }, { value: "buy_more", label: "Invest more while prices are low", score: 3 }] },
  { id: "horizon", section: "Risk comfort", ask: "For the money you invest, when might you need it?", why: "Money needed soon shouldn't be exposed to market swings.", weight: 8, type: "choice", options: [{ value: "short", label: "Within 3 years", score: 0 }, { value: "mid", label: "In 3 to 7 years", score: 1 }, { value: "long", label: "More than 7 years away", score: 2 }] },
  { id: "experience", section: "Risk comfort", ask: "How much investing experience do you have?", why: "It helps me explain things at the right level.", weight: 4, type: "choice", options: [{ value: "none", label: "None, I'm just starting", score: 0 }, { value: "some", label: "A little (FDs, a few funds)", score: 1 }, { value: "experienced", label: "Experienced (stocks and funds for years)", score: 2 }] },
  { id: "parentsSupport", section: "Family", ask: "Do you send money to parents or relatives every month? How much (₹)?", why: "It's a fixed commitment that should be in your plan.", weight: 5, type: "number", unit: "₹", min: 0, max: 1e8 },
  { id: "bigExpense12m", section: "Plans", ask: "Do you expect any big expense in the next 12 months (fees, wedding, gadget, vehicle, medical)?", why: "Anything big should become a goal so I can plan for it.", weight: 7, type: "bool" },
];

export function isAnswered(a: Answers, id: string) { const v = a[id]; return v !== undefined && v !== null && v !== ""; }

export function completeness(a: Answers) {
  const total = QUESTIONS.reduce((s, q) => s + q.weight, 0);
  const got = QUESTIONS.filter((q) => isAnswered(a, q.id)).reduce((s, q) => s + q.weight, 0);
  return { pct: Math.round((got / total) * 100), answered: QUESTIONS.filter((q) => isAnswered(a, q.id)).length, total: QUESTIONS.length };
}

/** Unanswered questions, most valuable first. */
export function nextQuestions(a: Answers, n = 3) {
  return QUESTIONS.filter((q) => !isAnswered(a, q.id)).sort((x, y) => y.weight - x.weight).slice(0, n);
}

export function validateAnswer(q: Question, v: unknown): number | string | boolean | null {
  if (q.type === "bool") return typeof v === "boolean" ? v : v === "true" ? true : v === "false" ? false : null;
  if (q.type === "choice") { const s = String(v); return q.options!.some((o) => o.value === s) ? s : null; }
  const n = Number(v);
  if (v === "" || v === null || v === undefined || !Number.isFinite(n)) return null;
  if (n < (q.min ?? 0) || n > (q.max ?? 1e12)) return null;
  return n;
}

export function riskScore(a: Answers): { level: "low" | "medium" | "high"; score: number; max: number } | null {
  const ids = ["riskReaction", "horizon", "experience"];
  if (!ids.every((id) => isAnswered(a, id))) return null;
  let score = 0, max = 0;
  for (const id of ids) {
    const q = QUESTIONS.find((x) => x.id === id)!;
    score += q.options!.find((o) => o.value === a[id])?.score ?? 0;
    max += Math.max(...q.options!.map((o) => o.score ?? 0));
  }
  const r = score / max;
  return { level: r < 0.34 ? "low" : r < 0.67 ? "medium" : "high", score, max };
}

export type Advice = { tone: "good" | "warn" | "info"; text: string };

/** General, rule-of-thumb guidance from the answers. */
export function adviceFromAnswers(p: Profile, a: Answers): Advice[] {
  const out: Advice[] = [];
  const rate = Number(a.loanRate);
  if (a.cardRevolve === true) out.push({ tone: "warn", text: "You carry a credit-card balance. Card interest is typically very high, so clearing it comes before new investing." });
  if (isAnswered(a, "loanRate") && rate >= 12 && p.totalDebt > 0) out.push({ tone: "warn", text: `Your costliest loan charges ${rate}% a year. Paying it down is a guaranteed saving of that much, which most investments can't promise. Consider prepaying before raising SIPs.` });
  else if (isAnswered(a, "loanRate") && rate > 0 && rate < 9 && p.totalDebt > 0) out.push({ tone: "info", text: `Your loan rate (${rate}%) is fairly low, so there's usually no rush to prepay it ahead of your emergency fund and goals.` });
  if (a.taxRegime === "old") {
    const used = Number(a.section80C) || 0;
    if (used < 150000) out.push({ tone: "info", text: `On the old regime you have about ${inr(150000 - used)} of Section 80C room left this year (EPF, PPF, ELSS, life-insurance premiums and similar count). Check current limits before acting.` });
  } else if (a.taxRegime === "unsure") out.push({ tone: "info", text: "Find out which tax regime you're on (your payslip or HR can tell you). It changes which investments save tax." });
  if (a.employerCover === true && !p.healthInsurance) out.push({ tone: "warn", text: "Your only health cover is from your employer. It usually ends if you leave or lose the job, so a personal policy is worth considering." });
  const rs = riskScore(a);
  if (rs && rs.level !== p.riskTolerance) out.push({ tone: "info", text: `You told me your risk comfort is ${p.riskTolerance}, but your answers suggest ${rs.level}. Update it in Settings if that fits you better. It changes the suggested asset mix.` });
  if (a.horizon === "short") out.push({ tone: "info", text: "Money you need within 3 years is better kept in safer options (savings, liquid or short-term funds) than in equity." });
  if (a.bigExpense12m === true) out.push({ tone: "info", text: "You expect a big expense this year. Add it as a goal so I can plan it alongside the rest." });
  if (Number(a.parentsSupport) > 0) out.push({ tone: "info", text: `You support family with ${inr(Number(a.parentsSupport))} a month. Make sure it's counted in your essentials.` });
  if (Number(a.annualBonus) > 0) out.push({ tone: "good", text: `Your yearly bonus (${inr(Number(a.annualBonus))}) could clear a big goal in one go. Plan where it goes before it arrives.` });
  return out;
}
