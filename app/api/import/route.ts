import { guarded, json, bad, body } from "@/lib/api";
import { db, ready_db } from "@/lib/db";
import { parseStatementCsv, parseSms, Txn } from "@/lib/finance";
import { txnHash } from "@/lib/hash";
import { encField } from "@/lib/crypto";

export const POST = guarded(async (req, { uid }) => {
  const b = await body(req);
  const text = String(b.text || "");
  if (!text.trim()) return bad("Nothing to import");
  if (text.length > 2_000_000) return bad("File too large (max 2 MB)");
  let rows: Txn[] = [];
  let skipped = 0;
  if (b.kind === "sms") {
    // one SMS per blank-line-separated block, or one per line
    const blocks = text.split(/\n\s*\n|\n(?=[A-Z]{2}-)/).map((s) => s.trim()).filter(Boolean);
    for (const m of blocks) { const t = parseSms(m); if (t) rows.push(t); else skipped++; }
  } else {
    const r = parseStatementCsv(text);
    rows = r.rows; skipped = r.skipped;
  }
  if (!rows.length) return bad("No transactions recognised. Check the format (CSV with date, description, debit/credit).");
  await ready_db();
  let added = 0, duplicates = 0;
  const stmts = [];
  for (const t of rows) {
    const hash = await txnHash(uid, t);
    stmts.push({ sql: "INSERT OR IGNORE INTO transactions (user_id,date,amount,type,category,merchant,note,method,hash) VALUES (?,?,?,?,?,?,?,?,?)", args: [uid, t.date, t.amount, t.type, t.category, (await encField(uid, "transactions.merchant", t.merchant)) ?? "", (await encField(uid, "transactions.note", t.note ?? "")) ?? "", t.method ?? "", hash] });
  }
  const res = await db().batch(stmts, "write");
  for (const r of res) r.rowsAffected ? added++ : duplicates++;
  return json({ ok: true, added, duplicates, skipped });
});
