import { inr, Profile } from "./finance";
import { pickSymbols } from "./advisorLive";

export const TRADE_RE = /\b(buy|sell|short|book profit|exit|invest in|which stock|which share|best stock|multibagger|target price|good time to|right time to|worth (buying|investing)|should i (hold|add|invest)|entry point|exit point|add more|average down)\b/i;
export const MARKET_RE = /(stock|share|nifty|sensex|fund|etf|crypto|bitcoin|ipo|option|f&o|equity|mutual)/i;

export const TRADE_REPLY = `I can't tell you which stock or fund to buy or sell, or when. I'm not a licensed adviser and nobody can reliably time the market.

What I can do:
- Show how much you can safely invest each month (see your plan on Home).
- Check your portfolio for concentration risk and track your own rules on the Invest page.
- Explain trade-offs (index fund vs active fund, SIP vs lump sum) using your numbers.

For a personal buy/sell recommendation, talk to a SEBI-registered investment adviser.`;

export function isTradeAdviceRequest(q: string) {
  return TRADE_RE.test(q) && (MARKET_RE.test(q) || pickSymbols(q, [], 1).length > 0);
}

export function buildContext(o: any, profile: Profile) {
  const s = o.summary;
  return [
    `Profile: ${profile.profession} in ${profile.sector}, ${profile.employmentType}, income ${inr(profile.monthlyIncome + profile.otherIncome)}/month, ${profile.dependents} dependents, risk ${profile.riskTolerance}.`,
    `Month ${o.month}: spent ${inr(s.totalSpend)}, income ${inr(s.totalIncome)}, invested ${inr(s.invested)}. Needs ${inr(s.needs)}, wants ${inr(s.wants)}.`,
    `Top categories: ${s.categories.slice(0, 6).map((c: any) => `${c.name} ${inr(c.amount)}`).join("; ") || "none yet"}.`,
    `Top merchants: ${s.topMerchants.slice(0, 5).map((c: any) => `${c.name} ${inr(c.amount)}`).join("; ") || "none yet"}.`,
    `Plan: emergency ${inr(o.plan.emergency)}, insurance ${inr(o.plan.insurance)}, debt prepay ${inr(o.plan.debtPrepay)}, invest ${inr(o.plan.invest)}, wants ${inr(o.plan.wants)}; savings rate ${o.plan.savingsRate}%.`,
    `Emergency fund: target ${inr(o.emergency.target)} (${o.emergency.months} months), have ${inr(o.emergency.current)} (${o.emergency.fundedPct}%), gap ${inr(o.emergency.gap)}.`,
    `Safe to spend: ${inr(o.safeToSpend.remaining)} left on wants, ${inr(o.safeToSpend.perDay)}/day for ${o.safeToSpend.daysLeft} days.`,
    `Insurance gaps: ${o.insurance.map((i: any) => `${i.kind} gap ${inr(i.gap)}`).join("; ")}.`,
    `Recurring: ${o.recurring.slice(0, 6).map((r: any) => `${r.merchant} ${inr(r.amount)}`).join("; ") || "none detected"}.`,
    `Portfolio value ${inr(o.portfolio.total)}, P&L ${inr(o.portfolio.pnl)}. SIPs ${inr(o.sipMonthly)}/month. Net worth ${inr(o.netWorth)}.`,
  ].join("\n");
}

/** Deterministic answers used when no LLM is configured or all providers fail. */
export function fallbackAnswer(question: string, o: any, profile: Profile): string {
  const ql = question.toLowerCase();
  const amt = question.match(/(?:rs\.?|inr|₹)?\s?(\d[\d,]*(?:\.\d+)?)\s?(k|l|lakh|lac)?/i);
  let amount = 0;
  if (amt) {
    amount = parseFloat(amt[1].replace(/,/g, ""));
    const u = (amt[2] || "").toLowerCase();
    if (u === "k") amount *= 1000; else if (u === "l" || u === "lakh" || u === "lac") amount *= 100000;
  }
  if (/afford|can i buy|should i buy a|can i spend/.test(ql) && amount > 0) {
    const left = o.safeToSpend.remaining;
    const efOk = o.emergency.fundedPct >= 100;
    if (amount <= left) return `Yes, ${inr(amount)} fits inside your remaining discretionary budget (${inr(left)} left this month).${efOk ? "" : ` Note your emergency fund is only ${o.emergency.fundedPct}% funded, so keep the extra low.`}`;
    return `${inr(amount)} is more than your remaining discretionary budget (${inr(left)} left, about ${inr(o.safeToSpend.perDay)}/day). Options: wait for next month, split it over time, or trim a category like ${o.summary.categories[0]?.name ?? "your top spend"}.`;
  }
  if (/emergency/.test(ql)) {
    const e = o.emergency;
    return `Your target is ${inr(e.target)} (${e.months} months of essentials, based on your ${profile.profession} role in ${profile.sector}). You have ${inr(e.current)} (${e.fundedPct}%). Gap: ${inr(e.gap)}. Saving ${inr(e.suggestedMonthly)}/month closes it in ${e.monthsToFillAtSuggested ?? "n/a"} months.`;
  }
  if (/spend|spent|where.*money|expense/.test(ql)) {
    const c = o.summary.categories.slice(0, 4).map((x: any) => `${x.name} ${inr(x.amount)}`).join(", ");
    return c ? `This month you've spent ${inr(o.summary.totalSpend)}. Biggest categories: ${c}.` : "No spending recorded for this month yet. Import a statement or add a transaction.";
  }
  if (/save|saving|plan|budget/.test(ql)) {
    const p = o.plan;
    return `Suggested monthly plan from your income ${inr(p.income)}: essentials ${inr(p.needs)}, emergency fund ${inr(p.emergency)}, insurance ${inr(p.insurance)}, debt prepay ${inr(p.debtPrepay)}, SIPs ${inr(p.invest)}, and ${inr(p.wants)} for wants.`;
  }
  return `Here's your snapshot: spent ${inr(o.summary.totalSpend)} this month, safe-to-spend ${inr(o.safeToSpend.remaining)}, emergency fund ${o.emergency.fundedPct}% funded, net worth ${inr(o.netWorth)}. Ask about affording a purchase, your emergency fund, spending, or your savings plan. (Connect an LLM key in settings for open-ended answers.)`;
}
