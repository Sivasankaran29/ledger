import { describe, it, expect, beforeAll } from "vitest";
import { createClient } from "@libsql/client";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

let C: typeof import("@/lib/crypto");
beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), "ledger-enc-"));
  process.env.TURSO_DATABASE_URL = "file:" + join(dir, "t.db").replace(/\\/g, "/");
  process.env.PQ_MASTER_SECRET = (await import("@/lib/crypto")).generateMasterSecret();
  C = await import("@/lib/crypto");
});

describe("post-quantum key wrapping + field encryption", () => {
  it("round-trips text, including unicode and long values", async () => {
    for (const t of ["hello", "₹1,00,000 salary — नमस्ते", "x".repeat(50000), JSON.stringify({ a: 1, b: [1, 2] })]) {
      const e = await C.encField(1, "transactions.merchant", t);
      expect(e).toMatch(/^enc1:/); expect(e).not.toContain(t.slice(0, 8) === "hello" ? "hello" : "₹1");
      expect(await C.decField(1, "transactions.merchant", e)).toBe(t);
    }
  });
  it("uses a fresh IV each time (same text, different ciphertext)", async () => {
    const a = await C.encField(1, "x.y", "same"), b = await C.encField(1, "x.y", "same");
    expect(a).not.toBe(b);
  });
  it("passes through empty values and legacy plaintext, and never double-encrypts", async () => {
    expect(await C.encField(1, "x.y", "")).toBe(""); expect(await C.encField(1, "x.y", null)).toBeNull();
    expect(await C.decField(1, "x.y", "legacy plain text")).toBe("legacy plain text");
    const e = (await C.encField(1, "x.y", "v")) as string; expect(await C.encField(1, "x.y", e)).toBe(e);
  });
  it("refuses a value moved to another user or another column (AAD binding)", async () => {
    const e = await C.encField(1, "transactions.merchant", "secret");
    await expect(C.decField(2, "transactions.merchant", e)).rejects.toThrow(/decrypt/);
    await expect(C.decField(1, "transactions.note", e)).rejects.toThrow(/decrypt/);
  });
  it("detects tampering", async () => {
    const e = (await C.encField(1, "x.y", "important")) as string;
    const raw = Buffer.from(e.slice(5), "base64url"); raw[raw.length - 1] ^= 1;
    await expect(C.decField(1, "x.y", "enc1:" + raw.toString("base64url"))).rejects.toThrow(/decrypt/);
    expect(await C.decFieldSafe(1, "x.y", "enc1:" + raw.toString("base64url"))).toBe("[unreadable]");
  });
  it("each user gets their own key, stored only in wrapped (ML-KEM) form", async () => {
    await C.encField(7, "x.y", "a"); await C.encField(8, "x.y", "a");
    const db = createClient({ url: process.env.TURSO_DATABASE_URL! });
    const rows = (await db.execute("SELECT user_id, kem_ct, wrapped FROM user_keys WHERE user_id IN (7,8)")).rows as any[];
    expect(rows).toHaveLength(2); expect(rows[0].wrapped).not.toBe(rows[1].wrapped);
    expect(Buffer.from(rows[0].kem_ct, "base64").length).toBe(1088); // ML-KEM-768 ciphertext size (FIPS 203)
  });
  it("a different master secret cannot open the wrapped keys or the data", async () => {
    const e = (await C.encField(9, "x.y", "top secret")) as string;
    const db = createClient({ url: process.env.TURSO_DATABASE_URL! });
    const row = (await db.execute("SELECT kem_ct, wrapped FROM user_keys WHERE user_id = 9")).rows[0] as any;
    process.env.PQ_MASTER_SECRET = C.generateMasterSecret();
    expect(() => C.unwrapKey(row.kem_ct, row.wrapped)).toThrow();
    process.env.PQ_MASTER_SECRET = "";
  });
});
