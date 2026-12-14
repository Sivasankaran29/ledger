/**
 * Field-level encryption with post-quantum key protection.
 *
 *  - Data:  AES-256-GCM (symmetric; considered quantum-resistant), random 96-bit IV, AAD binds each
 *           ciphertext to  userId|table.column  so values can't be swapped between users or columns.
 *  - Keys:  every user has a random 256-bit data key (DEK). The DEK is wrapped with ML-KEM-768
 *           (FIPS 203, post-quantum KEM): encapsulate to the master public key -> HKDF -> AES-GCM wrap.
 *  - Master: PQ_MASTER_SECRET (64-byte ML-KEM seed, base64) lives in Vercel env, NOT in the database.
 *           A database-only leak yields ciphertext plus wrapped keys that can't be opened without it.
 */
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { q, run } from "./db";

export const ENC_PREFIX = "enc1:";
const b64 = (u: Uint8Array | Buffer) => Buffer.from(u).toString("base64");
const unb64 = (s: string) => Buffer.from(s, "base64");

let keypair: { publicKey: Uint8Array; secretKey: Uint8Array } | null = null;
let keypairFor = "";

function masterSeed(): Buffer {
  const env = process.env.PQ_MASTER_SECRET;
  if (env) {
    const buf = unb64(env);
    if (buf.length !== 64) throw new Error("PQ_MASTER_SECRET must be 64 random bytes, base64-encoded");
    return buf;
  }
  if (process.env.NODE_ENV === "production") throw new Error("PQ_MASTER_SECRET must be set in production");
  return Buffer.from(hkdfSync("sha256", "ledger-dev-only-not-secret", "ledger", "master-seed", 64)); // dev/test only
}

function master() {
  const seed = masterSeed();
  const id = seed.toString("base64");
  if (!keypair || keypairFor !== id) { keypair = ml_kem768.keygen(new Uint8Array(seed)); keypairFor = id; }
  return keypair;
}

export function generateMasterSecret(): string { return randomBytes(64).toString("base64"); }

const kekFrom = (shared: Uint8Array) => Buffer.from(hkdfSync("sha256", Buffer.from(shared), Buffer.alloc(0), "ledger/dek-wrap/v1", 32));

function aesEncrypt(key: Buffer, plain: Buffer, aad: string): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]);
}
function aesDecrypt(key: Buffer, blob: Buffer, aad: string): Buffer {
  if (blob.length < 29) throw new Error("ciphertext too short");
  const d = createDecipheriv("aes-256-gcm", key, blob.subarray(0, 12));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(blob.subarray(12, 28));
  return Buffer.concat([d.update(blob.subarray(28)), d.final()]);
}

export function wrapKey(dek: Buffer): { kem_ct: string; wrapped: string } {
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(master().publicKey);
  return { kem_ct: b64(cipherText), wrapped: b64(aesEncrypt(kekFrom(sharedSecret), dek, "ledger-dek-wrap")) };
}
export function unwrapKey(kem_ct: string, wrapped: string): Buffer {
  const shared = ml_kem768.decapsulate(new Uint8Array(unb64(kem_ct)), master().secretKey);
  return aesDecrypt(kekFrom(shared), unb64(wrapped), "ledger-dek-wrap");
}

const dekCache = new Map<string, { dek: Buffer; t: number }>();
async function getDek(uid: number): Promise<Buffer> {
  master(); // makes sure keypairFor reflects the current master secret
  const ck = `${uid}:${keypairFor}`;
  const hit = dekCache.get(ck);
  if (hit && Date.now() - hit.t < 5 * 60_000) return hit.dek;
  let rows = await q<{ kem_ct: string; wrapped: string }>("SELECT kem_ct, wrapped FROM user_keys WHERE user_id = ?", [uid]);
  if (!rows[0]) {
    const w = wrapKey(randomBytes(32));
    await run("INSERT OR IGNORE INTO user_keys (user_id, kem_ct, wrapped) VALUES (?,?,?)", [uid, w.kem_ct, w.wrapped]); // another request may win the race
    rows = await q("SELECT kem_ct, wrapped FROM user_keys WHERE user_id = ?", [uid]);
  }
  const dek = unwrapKey(rows[0].kem_ct, rows[0].wrapped);
  dekCache.set(ck, { dek, t: Date.now() });
  return dek;
}

export const isEncrypted = (v: unknown): v is string => typeof v === "string" && v.startsWith(ENC_PREFIX);

/** Encrypt text for storage. Empty/null stay as they are; already-encrypted values are not re-encrypted. */
export async function encField(uid: number, ctx: string, plain: string | null | undefined): Promise<string | null | undefined> {
  if (plain === null || plain === undefined || plain === "") return plain;
  if (isEncrypted(plain)) return plain;
  const blob = aesEncrypt(await getDek(uid), Buffer.from(plain, "utf8"), `${uid}|${ctx}`);
  return ENC_PREFIX + blob.toString("base64url");
}

/** Decrypt a stored value. Legacy plaintext (no prefix) passes through. Tampering or the wrong key throws. */
export async function decField(uid: number, ctx: string, v: unknown): Promise<any> {
  if (!isEncrypted(v)) return v;
  try {
    return aesDecrypt(await getDek(uid), Buffer.from(v.slice(ENC_PREFIX.length), "base64url"), `${uid}|${ctx}`).toString("utf8");
  } catch { throw new Error("Could not decrypt stored data (wrong key or tampered)"); }
}

/** For lists: one bad row shows a placeholder instead of breaking the whole page. */
export async function decFieldSafe(uid: number, ctx: string, v: unknown): Promise<any> {
  try { return await decField(uid, ctx, v); } catch { return "[unreadable]"; }
}

/** Which columns are encrypted. Used by the backfill, export and the security status card. */
export const ENCRYPTED_COLUMNS: { table: string; column: string; pk: string }[] = [
  { table: "profiles", column: "data", pk: "user_id" },
  { table: "fact_find", column: "data", pk: "user_id" },
  { table: "transactions", column: "merchant", pk: "id" },
  { table: "transactions", column: "note", pk: "id" },
  { table: "wallets", column: "handle", pk: "id" },
  { table: "wallets", column: "label", pk: "id" },
  { table: "payments", column: "payee", pk: "id" },
  { table: "payments", column: "note", pk: "id" },
];
export const ctxOf = (table: string, column: string) => `${table}.${column}`;
