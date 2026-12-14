import { inr } from "./finance";

export const mailConfigured = () => !!process.env.RESEND_API_KEY;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

export async function sendMail(to: string, subject: string, html: string, text: string): Promise<{ sent: boolean; reason?: string }> {
  if (!mailConfigured()) return { sent: false, reason: "Email isn't configured (RESEND_API_KEY missing)." };
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM || "Ledger <onboarding@resend.dev>", to: [to], subject, html, text }),
    });
    if (!r.ok) return { sent: false, reason: `Email service said ${r.status}: ${(await r.text()).slice(0, 160)}` };
    return { sent: true };
  } catch (e: any) { return { sent: false, reason: "Couldn't reach the email service." }; }
}

export type DigestData = {
  name: string; date: string; appUrl: string;
  sips: { name: string; amount: number; confirmUrl: string }[];
  missedSips: { name: string; amount: number; date: string; confirmUrl: string }[];
  goalsDue: { name: string; amount: number; due: string; monthly: number }[];
  alerts: string[]; safeToSpend?: { perDay: number; remaining: number };
};

export function hasDigestContent(d: DigestData) { return d.sips.length + d.missedSips.length + d.goalsDue.length + d.alerts.length > 0; }

export function buildDigestEmail(d: DigestData): { subject: string; html: string; text: string } {
  const first = d.name.split(" ")[0] || "there";
  const subject = d.sips.length ? `Did you do today's SIP${d.sips.length > 1 ? "s" : ""}? (${d.sips.map((s) => inr(s.amount)).join(" + ")})` : `Your Ledger update for ${d.date}`;
  const h: string[] = [`<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1b1e2b"><h2 style="margin:0 0 4px">Hi ${esc(first)},</h2><p style="color:#6b7280;margin:0 0 16px">${esc(d.date)}</p>`];
  const t: string[] = [`Hi ${first},`, d.date, ""];
  const btn = (url: string, label: string) => `<a href="${esc(url)}" style="display:inline-block;background:#00b98b;color:#fff;text-decoration:none;padding:10px 16px;border-radius:10px;font-weight:600">${esc(label)}</a>`;
  if (d.sips.length) {
    h.push(`<h3>SIP day</h3>`); t.push("SIP DAY");
    for (const s of d.sips) { h.push(`<p><b>${esc(s.name)}</b>: ${inr(s.amount)}<br>${btn(s.confirmUrl, "Confirm status")}</p>`); t.push(`- ${s.name}: ${inr(s.amount)}. Confirm: ${s.confirmUrl}`); }
  }
  if (d.missedSips.length) {
    h.push(`<h3>Still unconfirmed</h3>`); t.push("", "STILL UNCONFIRMED");
    for (const s of d.missedSips) { h.push(`<p>${esc(s.name)} on ${esc(s.date)} (${inr(s.amount)}). ${btn(s.confirmUrl, "Update")}</p>`); t.push(`- ${s.name} on ${s.date}: ${s.confirmUrl}`); }
  }
  if (d.goalsDue.length) {
    h.push(`<h3>Coming up</h3><ul>`); t.push("", "COMING UP");
    for (const g of d.goalsDue) { h.push(`<li>${esc(g.name)}: ${inr(g.amount)} due ${esc(g.due)} (set aside about ${inr(g.monthly)}/month)</li>`); t.push(`- ${g.name}: ${inr(g.amount)} due ${g.due}`); }
    h.push(`</ul>`);
  }
  if (d.alerts.length) {
    h.push(`<h3>Your rules</h3><ul>`); t.push("", "YOUR RULES");
    for (const a of d.alerts) { h.push(`<li>${esc(a)}</li>`); t.push(`- ${a}`); }
    h.push(`</ul>`);
  }
  if (d.safeToSpend) { h.push(`<p style="color:#6b7280">Safe to spend today: ${inr(d.safeToSpend.perDay)} (${inr(d.safeToSpend.remaining)} left this month)</p>`); t.push("", `Safe to spend today: ${inr(d.safeToSpend.perDay)}`); }
  h.push(`<p style="font-size:12px;color:#9ca3af;margin-top:24px">Alerts are based on rules you set. They are not investment advice. <a href="${esc(d.appUrl)}">Open Ledger</a></p></div>`);
  t.push("", "Alerts are based on rules you set. Not investment advice.", d.appUrl);
  return { subject, html: h.join(""), text: t.join("\n") };
}
