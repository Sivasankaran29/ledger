import { NextResponse } from "next/server";
import { q, run } from "@/lib/db";

/** Email-link confirmation. The long random token is the credential, and the change needs a POST so mail scanners that only open links can't trigger it. */
export async function POST(req: Request) {
  const f = await req.formData();
  const token = String(f.get("t") || ""), action = String(f.get("a") || "");
  const url = new URL(req.url);
  const back = (s: string) => NextResponse.redirect(new URL(`/sip-confirm?t=${encodeURIComponent(token)}&r=${s}`, url.origin), 303);
  if (!/^[0-9a-f]{48}$/.test(token) || !["done", "skipped"].includes(action)) return back("invalid");
  const r = await run("UPDATE sip_checks SET status = ? WHERE token = ?", [action, token]);
  return back(r.rowsAffected ? action : "invalid");
}
export async function GET() { return NextResponse.redirect(new URL("/", "http://localhost"), 307); }
void q;
