import { guarded, json } from "@/lib/api";
import { q, run } from "@/lib/db";
import { destroySession } from "@/lib/auth";
import { ENCRYPTED_COLUMNS, ctxOf, decFieldSafe } from "@/lib/crypto";

const TABLES = ["transactions", "budgets", "goals", "sips", "holdings", "watchlist", "payments", "wallets"];

export const GET = guarded(async (_req, { uid, profile }) => {
  const data: Record<string, any> = { profile };
  for (const t of TABLES) {
    const cols = ENCRYPTED_COLUMNS.filter((c) => c.table === t);
    const rows = await q<any>(`SELECT * FROM ${t} WHERE user_id = ?`, [uid]);
    for (const r of rows) for (const c of cols) if (r[c.column] != null) r[c.column] = await decFieldSafe(uid, ctxOf(t, c.column), r[c.column]);
    data[t] = rows;
  }
  return new Response(JSON.stringify(data, null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="ledger-export.json"' } });
});

/** Permanently deletes the account and all data. */
export const DELETE = guarded(async (_req, { uid }) => {
  for (const t of TABLES) await run(`DELETE FROM ${t} WHERE user_id = ?`, [uid]);
  for (const t of ["fact_find", "sip_checks", "user_keys"]) await run(`DELETE FROM ${t} WHERE user_id = ?`, [uid]);
  await run("DELETE FROM profiles WHERE user_id = ?", [uid]);
  await run("DELETE FROM users WHERE id = ?", [uid]);
  await destroySession();
  return json({ ok: true });
});
