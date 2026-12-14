import { guarded, json, bad, body } from "@/lib/api";
import { q, run } from "@/lib/db";
import { ensureCheck, istToday } from "@/lib/digest";

/** In-app SIP-day confirmation (same thing the email link does). */
export const PATCH = guarded(async (req, { uid }) => {
  const b = await body(req);
  if (!["done", "skipped"].includes(b.status)) return bad("Invalid status");
  const sip = await q<any>("SELECT id FROM sips WHERE id = ? AND user_id = ?", [Number(b.sip_id), uid]);
  if (!sip[0]) return bad("Not found", 404);
  const c = await ensureCheck(uid, Number(b.sip_id), istToday());
  await run("UPDATE sip_checks SET status = ? WHERE id = ? AND user_id = ?", [b.status, c.id, uid]);
  return json({ ok: true });
});

export const GET = guarded(async (_req, { uid }) => json({ items: await q("SELECT c.id, c.sip_id, c.date, c.status, s.name, s.amount FROM sip_checks c JOIN sips s ON s.id = c.sip_id WHERE c.user_id = ? ORDER BY c.date DESC LIMIT 60", [uid]) }));
