import { z } from "zod";
import { q } from "@/lib/db";
import { createSession, verifyPassword, rateLimit, loadProfile } from "@/lib/auth";
import { bad, json, body } from "@/lib/api";

const S = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") ?? "local";
  if (!rateLimit(`login:${ip}`, 10)) return bad("Too many attempts, wait a minute", 429);
  const p = S.safeParse(await body(req));
  if (!p.success) return bad("Enter your email and password");
  const rows = await q<{ id: number; password_hash: string }>("SELECT id, password_hash FROM users WHERE email = ?", [p.data.email]);
  if (!rows[0] || !(await verifyPassword(p.data.password, rows[0].password_hash))) return bad("Incorrect email or password", 401);
  await createSession(rows[0].id);
  const pr = await loadProfile(rows[0].id);
  return json({ ok: true, onboarded: !!pr?.onboarded });
}
