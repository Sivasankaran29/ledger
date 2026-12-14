import { inr } from "./finance";

export type HoldingX = { symbol: string; qty: number; avg_price: number; last_price?: number; target_price?: number; stop_pct?: number; trail_pct?: number; buy_date?: string | null; peak_price?: number };
export type ExitAlert = { kind: "target" | "stop" | "trail" | "longterm"; text: string };

const DAY = 864e5;

/** Checks the rules the USER set. A trigger is a prompt to review, not a recommendation. */
export function exitStatus(h: HoldingX, price: number, today: string) {
  const alerts: ExitAlert[] = [];
  const gainPct = h.avg_price > 0 ? ((price - h.avg_price) / h.avg_price) * 100 : 0;
  const newPeak = Math.max(h.peak_price || 0, price, h.avg_price);
  if (h.target_price && h.target_price > 0 && price >= h.target_price)
    alerts.push({ kind: "target", text: `${h.symbol} reached your target of ${inr(h.target_price)} (now ${inr(price)}). Time to review whether to book profit. The decision is yours.` });
  if (h.stop_pct && h.stop_pct > 0) {
    const stop = h.avg_price * (1 - h.stop_pct / 100);
    if (price <= stop) alerts.push({ kind: "stop", text: `${h.symbol} fell to ${inr(price)}, below your stop-loss of ${inr(stop)} (${h.stop_pct}% under your buy price). Review your plan.` });
  }
  if (h.trail_pct && h.trail_pct > 0 && newPeak > h.avg_price) {
    const trail = newPeak * (1 - h.trail_pct / 100);
    if (price <= trail) alerts.push({ kind: "trail", text: `${h.symbol} is ${h.trail_pct}% below its peak of ${inr(newPeak)} since you bought. Your trailing-stop level (${inr(trail)}) was hit.` });
  }
  let holdingDays: number | null = null;
  if (h.buy_date && /^\d{4}-\d{2}-\d{2}$/.test(h.buy_date)) {
    holdingDays = Math.floor((new Date(today + "T00:00:00Z").getTime() - new Date(h.buy_date + "T00:00:00Z").getTime()) / DAY);
    if (gainPct > 0 && holdingDays >= 330 && holdingDays < 365)
      alerts.push({ kind: "longterm", text: `${h.symbol} completes 1 year in ${365 - holdingDays} day(s). Holdings older than a year are taxed at the lower long-term rate, so timing a sale matters. Check current tax rules.` });
  }
  return { gainPct: Math.round(gainPct * 100) / 100, newPeak, holdingDays, alerts };
}

export type InvestPlanInput = {
  amount: number; allocation: { equity: number; debt: number; gold: number };
  monthlyBudget: number; efFundedPct: number;
  symbol?: string; price?: number; portfolioTotal?: number; existingSymbolValue?: number;
};

/** "I want to invest ₹X": minimum ₹100, with an educational split and a whole-shares check for a stock. */
export function investAmountPlan(i: InvestPlanInput) {
  const errors: string[] = [];
  const notes: string[] = [];
  if (!Number.isFinite(i.amount) || i.amount < 100) errors.push("The minimum is ₹100.");
  if (i.amount > 1e8) errors.push("That amount looks too large. Check it.");
  if (errors.length) return { ok: false as const, errors, notes, split: null, stock: null };

  const eq = Math.round((i.amount * i.allocation.equity) / 100);
  const gold = Math.round((i.amount * i.allocation.gold) / 100);
  const split = { equity: eq, gold, debt: Math.max(0, i.amount - eq - gold) };

  if (i.efFundedPct < 34) notes.push(`Your emergency fund is only ${i.efFundedPct}% funded. Small amounts are fine for learning, but build the fund before investing larger sums.`);
  if (i.monthlyBudget === 0) notes.push("Your plan currently allows no investing. Treat this as a small starter amount.");
  else if (i.amount > i.monthlyBudget) notes.push(`This is more than the ${inr(i.monthlyBudget)}/month your plan allows for investing.`);
  if (i.amount < 500) notes.push("At this size, a mutual fund or ETF SIP is the practical route: many start at ₹100 and need no minimum share price. Confirm the minimum with your platform.");

  let stock: null | { symbol: string; price: number; shares: number; cost: number; leftover: number; pctOfPortfolioAfter: number; warning: string | null } = null;
  if (i.symbol && i.price && i.price > 0) {
    const shares = Math.floor(i.amount / i.price);
    const cost = Math.round(shares * i.price * 100) / 100;
    const total = (i.portfolioTotal || 0) + cost;
    const pct = total > 0 ? Math.round((((i.existingSymbolValue || 0) + cost) / total) * 10000) / 100 : 0;
    let warning: string | null = null;
    if (shares === 0) warning = `${inr(i.amount)} doesn't buy a single share of ${i.symbol} (${inr(i.price)} each). Indian exchanges sell whole shares only. Save up, pick the fund route, or choose a different amount.`;
    else if (pct > 20 && (i.portfolioTotal || 0) > 0) warning = `After this, ${i.symbol} would be ${pct}% of your portfolio, above the 20% single-stock limit many people use.`;
    stock = { symbol: i.symbol, price: i.price, shares, cost, leftover: Math.round((i.amount - cost) * 100) / 100, pctOfPortfolioAfter: pct, warning };
  }
  return { ok: true as const, errors, notes, split, stock };
}
