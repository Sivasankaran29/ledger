import { z } from "zod";
import { timingSafeEqual } from "node:crypto";
import { q, run } from "@/lib/db";
import { createSession, hashPassword, rateLimit } from "@/lib/auth";
import { bad, json, body } from "@/lib/api";

function passcodeOk(given: unknown) {
  const want = process.env.SIGNUP_PASSCODE;
  if (!want) return process.env.NODE_ENV !== "production"; // closed by default in production
  const a = Buffer.from(String(given ?? "")), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

const S = z.object({ name: z.string().trim().min(1).max(80), email: z.string().trim().toLowerCase().email().max(120), password: z.string().min(8).max(200) });

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") ?? "local";
  if (!rateLimit(`signup:${ip}`, 10)) return bad("Too many attempts, wait a minute", 429);
  const raw = await body(req);
  if (!process.env.SIGNUP_PASSCODE && process.env.NODE_ENV === "production") return bad("Sign-ups are closed", 403);
  if (!passcodeOk(raw.passcode)) return bad("Incorrect sign-up passcode", 403);
  const p = S.safeParse(raw);
  if (!p.success) return bad(p.error.issues[0].message.includes("email") ? "Enter a valid email" : "Name required and password must be 8+ characters");
  const { name, email, password } = p.data;
  if ((await q("SELECT id FROM users WHERE email = ?", [email])).length) return bad("An account with this email already exists", 409);
  const r = await run("INSERT INTO users (email, name, password_hash) VALUES (?,?,?)", [email, name, await hashPassword(password)]);
  const id = Number(r.lastInsertRowid);
  await createSession(id);
  return json({ ok: true, onboarded: false });
}
