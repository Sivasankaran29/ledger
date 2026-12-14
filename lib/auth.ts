import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { randomBytes, scrypt as _scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { q } from "./db";
import { decField } from "./crypto";

const scrypt = promisify(_scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const COOKIE = "ledger_session";

function secret() {
  const s = process.env.AUTH_SECRET || (process.env.NODE_ENV === "production" ? "" : "dev-only-secret-change-me-please-32chars");
  if (!s || s.length < 16) throw new Error("AUTH_SECRET must be set (16+ chars)");
  return new TextEncoder().encode(s);
}

export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  const h = await scrypt(pw, salt, 64);
  return `${salt.toString("hex")}:${h.toString("hex")}`;
}
export async function verifyPassword(pw: string, stored: string) {
  const [s, h] = stored.split(":");
  if (!s || !h) return false;
  const calc = await scrypt(pw, Buffer.from(s, "hex"), 64);
  const hb = Buffer.from(h, "hex");
  return hb.length === calc.length && timingSafeEqual(hb, calc);
}

export async function createSession(userId: number) {
  const token = await new SignJWT({ uid: userId }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("30d").sign(secret());
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 30 });
}
export async function destroySession() {
  (await cookies()).delete(COOKIE);
}
export async function currentUserId(): Promise<number | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  try {
    const { payload } = await jwtVerify(t, secret());
    return typeof payload.uid === "number" ? payload.uid : null;
  } catch { return null; }
}
export async function currentUser() {
  const id = await currentUserId();
  if (!id) return null;
  const rows = await q<{ id: number; email: string; name: string }>("SELECT id, email, name FROM users WHERE id = ?", [id]);
  return rows[0] ?? null;
}
export async function loadProfile(userId: number) {
  const rows = await q<{ data: string; onboarded: number }>("SELECT data, onboarded FROM profiles WHERE user_id = ?", [userId]);
  if (!rows[0]) return null;
  return { profile: JSON.parse(await decField(userId, "profiles.data", rows[0].data)), onboarded: !!rows[0].onboarded };
}

/** Minimal in-memory rate limiter (per instance) to slow brute force. */
const hits = new Map<string, { n: number; t: number }>();
export function rateLimit(key: string, max = 10, windowMs = 60_000) {
  const now = Date.now();
  const h = hits.get(key);
  if (!h || now - h.t > windowMs) { hits.set(key, { n: 1, t: now }); return true; }
  h.n++;
  return h.n <= max;
}
