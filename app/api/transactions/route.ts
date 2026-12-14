import { guarded, json, bad, body } from "@/lib/api";
import { q, run } from "@/lib/db";
import { CATEGORIES } from "@/lib/catalog";
import { categorize, parseDate } from "@/lib/finance";
import { txnHash } from "@/lib/hash";
import { encField, decFieldSafe } from "@/lib/crypto";

export const GET = guarded(async (req, { uid }) => {
  const u = new URL(req.url);
  const month = u.searchParams.get("month");
  const search = (u.searchParams.get("q") || "").trim();
  const cat = u.searchParams.get("category");
  let sql = "SELECT id, date, amount, type, category, merchant, note, method FROM transactions WHERE user_id = ?";
  const args: any[] = [uid];
  if (month && /^\d{4}-\d{2}$/.test(month)) { sql += " AND date LIKE ?"; args.push(`${month}%`); }
  if (cat) { sql += " AND category = ?"; args.push(cat); }
  sql += " ORDER BY date DESC, id DESC LIMIT 2000";
  // merchant and note are encrypted at rest, so search happens after decryption
  let items = await Promise.all((await q<any>(sql, args)).map(async (r) => ({ ...r, merchant: await decFieldSafe(uid, "transactions.merchant", r.merchant), note: await decFieldSafe(uid, "transactions.note", r.note) })));
  if (search) { const s = search.toLowerCase(); items = items.filter((r) => `${r.merchant} ${r.note}`.toLowerCase().includes(s)); }
  return json({ items: items.slice(0, 500) });
});

export const POST = guarded(async (req, { uid }) => {
  const b = await body(req);
  const date = parseDate(String(b.date || "")) ;
  const amount = Number(b.amount);
  const type = b.type === "income" ? "income" : "expense";
  const merchant = String(b.merchant || "").trim().slice(0, 80);
  if (!date) return bad("Enter a valid date");
  if (!(amount > 0) || amount > 1e9) return bad("Amount must be greater than 0");
  if (!merchant) return bad("Enter a merchant or description");
  const category = CATEGORIES.includes(b.category) ? b.category : categorize(merchant, type);
  const hash = await txnHash(uid, { date, amount, merchant, type });
  const r = await run("INSERT OR IGNORE INTO transactions (user_id,date,amount,type,category,merchant,note,method,hash) VALUES (?,?,?,?,?,?,?,?,?)", [uid, date, amount, type, category, await encField(uid, "transactions.merchant", merchant), await encField(uid, "transactions.note", String(b.note || "").slice(0, 200)), String(b.method || "Manual").slice(0, 20), hash]);
  if (!r.rowsAffected) return bad("This looks like a duplicate transaction", 409);
  return json({ ok: true, id: Number(r.lastInsertRowid), category });
});

export const PATCH = guarded(async (req, { uid }) => {
  const b = await body(req);
  const sets: string[] = [], args: any[] = [];
  if (b.category !== undefined) { if (!CATEGORIES.includes(b.category)) return bad("Unknown category"); sets.push("category = ?"); args.push(b.category); }
  if (b.date !== undefined) { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.date))) return bad("Enter a valid date"); sets.push("date = ?"); args.push(b.date); }
  if (b.amount !== undefined) { const a = Number(b.amount); if (!Number.isFinite(a) || a <= 0 || a > 1e10) return bad("Enter a valid amount"); sets.push("amount = ?"); args.push(a); }
  if (b.type !== undefined) { if (!["expense", "income"].includes(b.type)) return bad("Invalid type"); sets.push("type = ?"); args.push(b.type); }
  if (b.merchant !== undefined) { const m = String(b.merchant).trim().slice(0, 120); if (!m) return bad("Enter a description"); sets.push("merchant = ?"); args.push(await encField(uid, "transactions.merchant", m)); }
  if (b.note !== undefined) { sets.push("note = ?"); args.push((await encField(uid, "transactions.note", String(b.note).slice(0, 300))) ?? ""); }
  if (!sets.length) return bad("Nothing to update");
  const r = await run(`UPDATE transactions SET ${sets.join(", ")} WHERE id = ? AND user_id = ?`, [...args, Number(b.id), uid]);
  return r.rowsAffected ? json({ ok: true }) : bad("Not found", 404);
});

export const DELETE = guarded(async (req, { uid }) => {
  const id = Number(new URL(req.url).searchParams.get("id"));
  const r = await run("DELETE FROM transactions WHERE id = ? AND user_id = ?", [id, uid]);
  return r.rowsAffected ? json({ ok: true }) : bad("Not found", 404);
});
