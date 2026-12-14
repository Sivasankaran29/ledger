import { guarded, json, bad, body } from "@/lib/api";
import { q, run } from "@/lib/db";
import { upiLink, categorize } from "@/lib/finance";
import { txnHash } from "@/lib/hash";
import { encField, decFieldSafe } from "@/lib/crypto";

export const GET = guarded(async (_req, { uid }) => {
  const rows = await q<any>("SELECT * FROM payments WHERE user_id = ? ORDER BY id DESC LIMIT 100", [uid]);
  return json({ items: await Promise.all(rows.map(async (r) => ({ ...r, payee: await decFieldSafe(uid, "payments.payee", r.payee), note: await decFieldSafe(uid, "payments.note", r.note) }))) });
});

/** Creates a payment *intent*. Nothing is paid until the user approves inside their UPI / HandCash app. */
export const POST = guarded(async (req, { uid }) => {
  const b = await body(req);
  const amount = Number(b.amount);
  const note = String(b.note || "").slice(0, 50);
  if (!(amount > 0)) return bad("Enter a valid amount");
  if (b.kind === "upi") {
    let link: string;
    try { link = upiLink({ vpa: String(b.payee || "").trim(), name: String(b.name || ""), amount, note }); } catch (e: any) { return bad(e.message); }
    const r = await run("INSERT INTO payments (user_id, kind, payee, amount, note) VALUES (?,?,?,?,?)", [uid, "upi", await encField(uid, "payments.payee", String(b.payee).trim()), amount, await encField(uid, "payments.note", note)]);
    return json({ ok: true, id: Number(r.lastInsertRowid), link, instructions: "Open the link on your phone and approve in GPay / Paytm / PhonePe, then tap Mark as paid." });
  }
  if (b.kind === "handcash") {
    const handle = String(b.payee || "").trim().replace(/^\$/, "");
    if (!/^[a-zA-Z0-9_]{2,30}$/.test(handle)) return bad("Enter a valid HandCash handle");
    const w = await q<any>("SELECT cap FROM wallets WHERE user_id = ? AND kind = 'handcash' ORDER BY id DESC LIMIT 1", [uid]);
    const cap = Number(w[0]?.cap || 0);
    if (cap > 0 && amount > cap) return bad(`Amount exceeds your HandCash spend cap of ${cap}`);
    const r = await run("INSERT INTO payments (user_id, kind, payee, amount, note) VALUES (?,?,?,?,?)", [uid, "handcash", await encField(uid, "payments.payee", handle), amount, await encField(uid, "payments.note", note)]);
    return json({ ok: true, id: Number(r.lastInsertRowid), link: `https://handcash.io/$${handle}`, instructions: "Open HandCash, pay this handle, then tap Mark as paid. Amounts are in your wallet's currency." });
  }
  return bad("Unknown payment kind");
});

export const PATCH = guarded(async (req, { uid }) => {
  const b = await body(req);
  if (!["paid", "cancelled"].includes(b.status)) return bad("Invalid status");
  const rows = await q<any>("SELECT * FROM payments WHERE id = ? AND user_id = ?", [Number(b.id), uid]);
  const p = rows[0];
  if (!p) return bad("Not found", 404);
  if (p.status !== "pending") return bad(`Already ${p.status}`, 409);
  await run("UPDATE payments SET status = ? WHERE id = ?", [b.status, p.id]);
  if (b.status === "paid" && p.kind === "upi") {
    const date = new Date().toISOString().slice(0, 10);
    const pNote = await decFieldSafe(uid, "payments.note", p.note), pPayee = await decFieldSafe(uid, "payments.payee", p.payee);
    const merchant = String(pNote || pPayee);
    const t = { date, amount: Number(p.amount), merchant, type: "expense" as const };
    await run("INSERT OR IGNORE INTO transactions (user_id,date,amount,type,category,merchant,note,method,hash) VALUES (?,?,?,?,?,?,?,?,?)", [uid, date, t.amount, "expense", categorize(merchant), await encField(uid, "transactions.merchant", merchant), await encField(uid, "transactions.note", `Paid to ${pPayee}`), "UPI", await txnHash(uid, t)]);
  }
  return json({ ok: true });
});
