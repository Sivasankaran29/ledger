import { guarded, json, bad } from "@/lib/api";
import { q } from "@/lib/db";
import { buildDigestEmail, mailConfigured, sendMail } from "@/lib/mail";
import { rateLimit } from "@/lib/auth";

export const POST = guarded(async (req, { uid, profile }) => {
  if (!rateLimit(`mailtest:${uid}`, 3, 10 * 60_000)) return bad("Please wait a few minutes before sending another test", 429);
  if (!mailConfigured()) return json({ sent: false, reason: "Email isn't set up on this server yet. The owner needs to add an email service key (RESEND_API_KEY)." });
  const u = await q<any>("SELECT email FROM users WHERE id = ?", [uid]);
  const origin = new URL(req.url).origin;
  const e = buildDigestEmail({ name: profile.fullName, date: new Date().toISOString().slice(0, 10), appUrl: origin, sips: [], missedSips: [], goalsDue: [], alerts: ["This is a test email from Ledger. Your reminders will look like this."], safeToSpend: undefined });
  return json(await sendMail(String(u[0].email), "Ledger test email", e.html, e.text));
});
