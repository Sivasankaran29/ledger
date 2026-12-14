import { guarded, json } from "@/lib/api";
import { q } from "@/lib/db";
import { ENCRYPTED_COLUMNS, ENC_PREFIX } from "@/lib/crypto";

/** Tells the signed-in user how their own data is protected. */
export const GET = guarded(async (_req, { uid }) => {
  let encrypted = 0, plain = 0;
  for (const c of ENCRYPTED_COLUMNS) {
    const rows = await q<any>(`SELECT SUM(CASE WHEN ${c.column} LIKE '${ENC_PREFIX}%' THEN 1 ELSE 0 END) AS e, SUM(CASE WHEN ${c.column} NOT LIKE '${ENC_PREFIX}%' AND ${c.column} <> '' THEN 1 ELSE 0 END) AS p FROM ${c.table} WHERE user_id = ? AND ${c.column} IS NOT NULL`, [uid]);
    encrypted += Number(rows[0]?.e || 0); plain += Number(rows[0]?.p || 0);
  }
  return json({
    encryptedFields: encrypted, plaintextFields: plain,
    fields: ["Profile (income, debts, family)", "Interview answers", "Transaction merchants and notes", "UPI / HandCash handles and labels", "Payment payees and notes"],
    cipher: "AES-256-GCM", keyProtection: "ML-KEM-768 (NIST FIPS 203, post-quantum)",
    notes: [
      "Each user has their own data key, wrapped with a post-quantum key that lives outside the database.",
      "A stolen database alone can't be read, now or by a future quantum computer.",
      "Amounts, dates and categories stay readable so totals and charts work.",
      "The app server must decrypt your data to show it to you, so the server's own secrets must be protected.",
    ],
  });
});
