import { timingSafeEqual } from "node:crypto";
import { json, bad } from "@/lib/api";
import { q } from "@/lib/db";
import { loadProfile } from "@/lib/auth";
import { buildDigest, getFactFind, istToday } from "@/lib/digest";
import { buildDigestEmail, hasDigestContent, mailConfigured, sendMail } from "@/lib/mail";

export const maxDuration = 60;

function authorised(req: Request) {
  const want = process.env.CRON_SECRET;
  if (!want) return false;
  const got = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(got), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Runs once a day (Vercel Cron, ~9:00 IST): refreshes prices, prepares SIP-day checks and sends each opted-in user one email. */
export async function GET(req: Request) {
  if (!authorised(req)) return bad("Not authorised", 401);
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  const appUrl = process.env.APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : new URL(req.url).origin);
  const users = await q<any>("SELECT id, email FROM users");
  const out = { date: istToday(), users: users.length, emailed: 0, skippedNoContent: 0, optedOut: 0, failed: 0, mailConfigured: mailConfigured(), dry, notes: [] as string[] };
  for (const u of users) {
    try {
      const p = await loadProfile(Number(u.id));
      if (!p?.onboarded) continue;
      const ff = await getFactFind(Number(u.id));
      const d = await buildDigest(Number(u.id), p.profile, appUrl);
      if (ff._prefs?.emailReminders === false) { out.optedOut++; continue; }
      if (!hasDigestContent(d)) { out.skippedNoContent++; continue; }
      if (dry || !mailConfigured()) { out.emailed += 0; if (!mailConfigured() && !out.notes.includes("RESEND_API_KEY not set: emails were prepared but not sent")) out.notes.push("RESEND_API_KEY not set: emails were prepared but not sent"); continue; }
      const e = buildDigestEmail(d);
      const r = await sendMail(String(u.email), e.subject, e.html, e.text);
      if (r.sent) out.emailed++; else { out.failed++; out.notes.push(r.reason || "send failed"); }
    } catch { out.failed++; }
  }
  return json(out);
}
