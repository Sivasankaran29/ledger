import { guarded, json, bad, body } from "@/lib/api";
import { run } from "@/lib/db";
import { CATEGORIES } from "@/lib/catalog";

export const PUT = guarded(async (req, { uid }) => {
  const b = await body(req);
  const items: { category: string; limit: number }[] = Array.isArray(b.items) ? b.items : [{ category: b.category, limit: b.limit }];
  for (const i of items) {
    if (!CATEGORIES.includes(i.category as any)) return bad(`Unknown category ${i.category}`);
    if (!(Number(i.limit) >= 0)) return bad("Limit must be 0 or more");
  }
  for (const i of items) {
    if (Number(i.limit) === 0) await run("DELETE FROM budgets WHERE user_id = ? AND category = ?", [uid, i.category]);
    else await run("INSERT INTO budgets (user_id, category, lim) VALUES (?,?,?) ON CONFLICT(user_id, category) DO UPDATE SET lim = excluded.lim", [uid, i.category, Number(i.limit)]);
  }
  return json({ ok: true });
});
