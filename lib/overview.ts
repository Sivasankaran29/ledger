import { q } from "./db";
import { decFieldSafe } from "./crypto";
import {
  Profile, Txn, summarize, monthlyTrend, categoryChanges, detectRecurring, findAnomalies, budgetStatus, safeToSpend,
  emergencyFundPlan, monthlyPlan, insuranceGaps, suggestedAllocation, suggestBudgets, portfolioStats, shiftMonth,
} from "./finance";
import { NEEDS } from "./catalog";

export const thisMonth = () => new Date().toISOString().slice(0, 7);

export async function loadTxns(uid: number): Promise<Txn[]> {
  const rows = await q<any>("SELECT id, date, amount, type, category, merchant, note, method FROM transactions WHERE user_id = ? ORDER BY date DESC, id DESC", [uid]);
  return Promise.all(rows.map(async (r) => ({ id: Number(r.id), date: String(r.date), amount: Number(r.amount), type: r.type, category: String(r.category), merchant: String((await decFieldSafe(uid, "transactions.merchant", r.merchant)) ?? ""), note: (await decFieldSafe(uid, "transactions.note", r.note)) ?? "", method: r.method ?? "" })));
}

export async function buildOverview(uid: number, profile: Profile, month = thisMonth()) {
  const [txns, budgetRows, goals, sips, holdings] = await Promise.all([
    loadTxns(uid),
    q<any>("SELECT category, lim FROM budgets WHERE user_id = ?", [uid]),
    q<any>("SELECT * FROM goals WHERE user_id = ?", [uid]),
    q<any>("SELECT * FROM sips WHERE user_id = ?", [uid]),
    q<any>("SELECT * FROM holdings WHERE user_id = ?", [uid]),
  ]);
  const now = new Date();
  const isCurrent = month === thisMonth();
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const day = isCurrent ? now.getDate() : daysInMonth;

  const summary = summarize(txns, month);
  const prev = summarize(txns, shiftMonth(month, -1));
  const sipMonthly = sips.reduce((s: number, x: any) => s + Number(x.amount), 0);
  const goalSaved = goals.reduce((s: number, g: any) => s + Number(g.saved), 0);
  // Emergency fund progress: profile liquid savings is the baseline the user told us
  const ef = emergencyFundPlan(profile);
  const plan = monthlyPlan(profile, ef);
  const budgets = budgetRows.map((b: any) => ({ category: String(b.category), limit: Number(b.lim) }));
  const bStatus = budgetStatus(Object.fromEntries(summary.categories.map((c) => [c.name, c.amount])), budgets, day, daysInMonth);
  const wantsSpent = summary.categories.filter((c) => !NEEDS.has(c.name) && c.name !== "Investments").reduce((s, c) => s + c.amount, 0);
  const sts = safeToSpend(plan, wantsSpent, day, daysInMonth);
  const port = portfolioStats(holdings.map((h: any) => ({ symbol: h.symbol, qty: Number(h.qty), avgPrice: Number(h.avg_price), lastPrice: Number(h.last_price) })));
  const netWorth = profile.liquidSavings + profile.investments + goalSaved + port.total - profile.totalDebt;

  return {
    month, day, daysInMonth, summary, prevSummary: prev,
    trend: monthlyTrend(txns, month, 6),
    changes: categoryChanges(txns, month).slice(0, 6),
    recurring: detectRecurring(txns).slice(0, 12),
    anomalies: findAnomalies(txns, month),
    budgets: bStatus,
    budgetSuggestions: suggestBudgets(txns, month),
    safeToSpend: sts,
    plan, emergency: ef,
    insurance: insuranceGaps(profile),
    allocation: suggestedAllocation(profile),
    sipMonthly, goals, sips, portfolio: port,
    netWorth,
    txnCount: txns.length,
  };
}
