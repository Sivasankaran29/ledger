import { timingSafeEqual } from "node:crypto";
import { json, bad } from "@/lib/api";
import { q, run } from "@/lib/db";
import { ENCRYPTED_COLUMNS, ctxOf, decField, encField, ENC_PREFIX } from "@/lib/crypto";

export const maxDuration = 60;

function authorised(req: Request) {
  const want = process.env.CRON_SECRET;
  if (!want) return false;
  const got = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(got), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * One-off, idempotent: encrypts values that were stored as plain text before encryption existed.
 * Default is a dry run. Add ?apply=1 to write. Every value is decrypted again and compared before the
 * row is touched, and the update only happens if the stored value is still the one we read.
 * Nothing is ever deleted.
 */
export async function POST(req: Request) {
  if (!authorised(req)) return bad("Not authorised", 401);
  const apply = new URL(req.url).searchParams.get("apply") === "1";
  const report: Record<string, { plaintext: number; encrypted: number; failed: number }> = {};
  for (const c of ENCRYPTED_COLUMNS) {
    const key = `${c.table}.${c.column}`;
    const r = (report[key] = { plaintext: 0, encrypted: 0, failed: 0 });
    const sel = c.table === "profiles" || c.table === "fact_find" ? `${c.pk} AS pk, user_id AS uid` : `${c.pk} AS pk, user_id AS uid`;
    const rows = await q<any>(`SELECT ${sel}, ${c.column} AS v FROM ${c.table} WHERE ${c.column} IS NOT NULL AND ${c.column} <> '' AND ${c.column} NOT LIKE '${ENC_PREFIX}%'`);
    r.plaintext = rows.length;
    if (!apply) continue;
    for (const row of rows) {
      try {
        const uid = Number(row.uid), ctx = ctxOf(c.table, c.column), plain = String(row.v);
        const enc = (await encField(uid, ctx, plain)) as string;
        if ((await decField(uid, ctx, enc)) !== plain) throw new Error("verify failed");
        const res = await run(`UPDATE ${c.table} SET ${c.column} = ? WHERE ${c.pk} = ? AND ${c.column} = ?`, [enc, row.pk, plain]);
        if (res.rowsAffected) r.encrypted++;
      } catch { r.failed++; }
    }
  }
  return json({ applied: apply, report });
}
