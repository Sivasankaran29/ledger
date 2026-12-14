import { guarded, json } from "@/lib/api";
import { q, run } from "@/lib/db";
import { fetchCloses } from "@/lib/market";

/** Refresh last price for all holdings. Free Yahoo data: may be delayed or unavailable. */
export const POST = guarded(async (_req, { uid }) => {
  const hs = await q<any>("SELECT id, symbol FROM holdings WHERE user_id = ?", [uid]);
  const results: { symbol: string; price?: number; error?: string }[] = [];
  for (const h of hs) {
    const r = await fetchCloses(h.symbol);
    if ("error" in r) { results.push({ symbol: h.symbol, error: r.error }); continue; }
    await run("UPDATE holdings SET last_price = ? WHERE id = ? AND user_id = ?", [r.price, h.id, uid]);
    results.push({ symbol: h.symbol, price: r.price });
  }
  return json({ ok: true, results });
});
