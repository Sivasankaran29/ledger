import { guarded, json, bad } from "@/lib/api";
import { buildOverview } from "@/lib/overview";
import { investAmountPlan } from "@/lib/exits";
import { fetchCloses } from "@/lib/market";

export const GET = guarded(async (req, { uid, profile }) => {
  const u = new URL(req.url);
  const amount = Number(u.searchParams.get("amount"));
  const symbol = (u.searchParams.get("symbol") || "").trim().toUpperCase().slice(0, 20);
  if (!Number.isFinite(amount)) return bad("Enter an amount");
  const o = await buildOverview(uid, profile);
  let price: number | undefined, priceNote: string | undefined;
  if (symbol) { const d = await fetchCloses(symbol); if ("error" in d) priceNote = `Couldn't get a price for ${symbol} (${d.error}).`; else price = d.price; }
  const existing = o.portfolio.rows.find((r: any) => String(r.symbol).toUpperCase() === symbol);
  const plan = investAmountPlan({ amount, allocation: { equity: o.allocation.equity, debt: o.allocation.debt, gold: o.allocation.gold }, monthlyBudget: o.plan.invest, efFundedPct: o.emergency.fundedPct, symbol: symbol || undefined, price, portfolioTotal: o.portfolio.total, existingSymbolValue: existing?.value ?? 0 });
  return json({ ...plan, priceNote, disclaimer: "Educational split based on your profile. Not a recommendation of any specific stock or fund." });
});
