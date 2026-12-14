import { guarded, json, bad, body } from "@/lib/api";
import { q, run } from "@/lib/db";
import { fetchCloses } from "@/lib/market";
import { computeMetrics, evaluateRule, RuleCond } from "@/lib/finance";

const METRICS = ["price", "rsi", "sma50", "sma200", "drop_from_high", "weight"];

function validConds(c: any): c is RuleCond[] {
  return Array.isArray(c) && c.length > 0 && c.length <= 6 && c.every((x) => METRICS.includes(x.metric) && (x.op === "<" || x.op === ">") && Number.isFinite(Number(x.value)));
}

/** GET evaluates every saved rule against live (delayed) data. */
export const GET = guarded(async (_req, { uid }) => {
  const rows = await q<any>("SELECT * FROM watchlist WHERE user_id = ? ORDER BY id DESC", [uid]);
  const holdings = await q<any>("SELECT symbol, qty, last_price, avg_price FROM holdings WHERE user_id = ?", [uid]);
  const total = holdings.reduce((s: number, h: any) => s + Number(h.qty) * (Number(h.last_price) || Number(h.avg_price)), 0);
  const cache = new Map<string, any>();
  const items = [];
  for (const r of rows) {
    const conds = JSON.parse(r.rule) as RuleCond[];
    if (!cache.has(r.symbol)) cache.set(r.symbol, await fetchCloses(r.symbol));
    const d = cache.get(r.symbol);
    if ("error" in d) { items.push({ id: r.id, symbol: r.symbol, label: r.label, conds, error: d.error }); continue; }
    const h = holdings.find((x: any) => x.symbol.toUpperCase() === String(r.symbol).toUpperCase());
    const w = h && total > 0 ? ((Number(h.qty) * d.price) / total) * 100 : 0;
    const metrics = computeMetrics(d.closes, w);
    const ev = evaluateRule(conds, metrics);
    items.push({ id: r.id, symbol: r.symbol, label: r.label, conds, price: d.price, metrics, matched: ev.matched, detail: ev.detail });
  }
  return json({ items, note: "Rules are yours. A match is an alert to review, not a recommendation." });
});

export const POST = guarded(async (req, { uid }) => {
  const b = await body(req);
  const symbol = String(b.symbol || "").trim().toUpperCase().slice(0, 20);
  if (!symbol) return bad("Enter a symbol, e.g. RELIANCE");
  if (!validConds(b.conds)) return bad("Add at least one valid condition");
  const r = await run("INSERT INTO watchlist (user_id, symbol, rule, label) VALUES (?,?,?,?)", [uid, symbol, JSON.stringify(b.conds.map((c: any) => ({ metric: c.metric, op: c.op, value: Number(c.value) }))), String(b.label || "").slice(0, 60)]);
  return json({ ok: true, id: Number(r.lastInsertRowid) });
});

export const DELETE = guarded(async (req, { uid }) => {
  const id = Number(new URL(req.url).searchParams.get("id"));
  const r = await run("DELETE FROM watchlist WHERE id = ? AND user_id = ?", [id, uid]);
  return r.rowsAffected ? json({ ok: true }) : bad("Not found", 404);
});
