import { createClient } from "@libsql/client";
const BASE = "http://localhost:3100", CRON = process.env.CRON_SECRET, PASS = process.env.PASSCODE;
let pass = 0, fail = 0, jar = "";
const ok = (c, m, x) => { if (c) { pass++; console.log("  ok  ", m); } else { fail++; console.log("  FAIL", m, x ?? ""); } };
const call = async (p, body, method = body ? "POST" : "GET", headers = {}) => {
  const r = await fetch(BASE + p, { method, redirect: "manual", headers: { "Content-Type": "application/json", cookie: jar, ...headers }, body: body ? JSON.stringify(body) : undefined });
  for (const c of r.headers.getSetCookie?.() ?? []) jar = c.split(";")[0];
  const text = await r.text(); let j = {}; try { j = JSON.parse(text); } catch {}
  return { s: r.status, j, text, h: r.headers };
};
const db = createClient({ url: "file:ledger.db" });
const raw = async (sql, args = []) => (await db.execute({ sql, args })).rows;

console.log("Encryption at rest");
let r = await call("/api/auth/signup", { name: "Enc Check", email: "enc@example.com", password: "enc-check-pass-1", passcode: PASS }); ok(r.s === 200, "signup");
r = await call("/api/profile", { fullName: "Enc Check", dob: "1994-02-02", city: "Chennai", employmentType: "salaried_private", profession: "Analyst", sector: "banking_finance", monthlyIncome: 123456, rent: 20000, essentials: 15000, liquidSavings: 50000 }, "PUT"); ok(r.s === 200, "profile saved");
const uid = (await raw("SELECT id FROM users WHERE email = 'enc@example.com'"))[0].id;
let p = (await raw("SELECT data FROM profiles WHERE user_id = ?", [uid]))[0].data;
ok(String(p).startsWith("enc1:") && !/123456|Analyst|Chennai/.test(p), "profile is ciphertext in the database (no income/city/job visible)");
r = await call("/api/profile"); ok(r.j.profile?.monthlyIncome === 123456 && r.j.profile?.city === "Chennai", "API still returns the decrypted profile");

await call("/api/transactions", { date: new Date().toISOString().slice(0, 10), merchant: "SecretShopXYZ", amount: 777, note: "private note ABC" });
let t = (await raw("SELECT merchant, note, amount, category FROM transactions WHERE user_id = ?", [uid]))[0];
ok(String(t.merchant).startsWith("enc1:") && String(t.note).startsWith("enc1:") && !/SecretShop|private note/.test(JSON.stringify(t)), "transaction merchant + note are ciphertext");
ok(t.amount === 777, "amount stays readable for totals");
r = await call("/api/transactions"); ok(r.j.items.some((x) => x.merchant === "SecretShopXYZ" && x.note === "private note ABC"), "API returns decrypted merchant and note");
r = await call("/api/transactions?q=secretshop"); ok(r.j.items.length === 1, "search still works on encrypted data");
r = await call("/api/transactions?q=nothingmatches"); ok(r.j.items.length === 0, "search filters correctly");
r = await call("/api/overview"); ok(r.s === 200 && r.j.summary.topMerchants.some((m) => m.name === "SecretShopXYZ"), "dashboard analytics work on decrypted merchants");

await call("/api/crud/wallets", { kind: "upi", handle: "private.name@okaxis", label: "My personal UPI" });
let w = (await raw("SELECT handle, label FROM wallets WHERE user_id = ?", [uid]))[0];
ok(String(w.handle).startsWith("enc1:") && !/private\.name|personal/.test(JSON.stringify(w)), "wallet handle + label are ciphertext");
r = await call("/api/crud/wallets"); ok(r.j.items[0].handle === "private.name@okaxis", "wallet API returns decrypted handle");
r = await call("/api/payments", { kind: "upi", payee: "shop.owner@okaxis", name: "Shop", amount: 50, note: "lunch" }); ok(r.s === 200 && r.j.link.includes("shop.owner%40okaxis"), "UPI link still built from the real handle");
let pay = (await raw("SELECT payee, note FROM payments WHERE user_id = ?", [uid]))[0]; ok(String(pay.payee).startsWith("enc1:") && !/shop\.owner/.test(JSON.stringify(pay)), "payment payee is ciphertext");
r = await call("/api/payments"); ok(r.j.items[0].payee === "shop.owner@okaxis", "payments API returns decrypted payee");
await call("/api/payments", { id: r.j.items[0].id, status: "paid" }, "PATCH");
r = await call("/api/transactions?q=lunch"); ok(r.j.items.length === 1 && r.j.items[0].method === "UPI", "paid UPI payment appears as a (decrypted) transaction");

const keys = await raw("SELECT kem_ct, wrapped FROM user_keys WHERE user_id = ?", [uid]);
ok(keys.length === 1 && Buffer.from(keys[0].kem_ct, "base64").length === 1088, "per-user data key stored only as an ML-KEM-768 wrapped key");

console.log("Export + status");
r = await call("/api/export"); ok(r.s === 200 && r.j.transactions.some((x) => x.merchant === "SecretShopXYZ") && r.j.wallets[0].handle === "private.name@okaxis", "export gives the owner readable data");
r = await call("/api/security"); ok(r.s === 200 && r.j.encryptedFields >= 6 && r.j.plaintextFields === 0 && /ML-KEM/.test(r.j.keyProtection), "security status: all fields encrypted", JSON.stringify(r.j).slice(0, 160));

console.log("Legacy plain-text rows + backfill");
await db.execute({ sql: "INSERT INTO transactions (user_id,date,amount,type,category,merchant,note,method,hash) VALUES (?,?,?,?,?,?,?,?,?)", args: [uid, new Date().toISOString().slice(0, 10), 55, "expense", "Other", "LegacyPlainShop", "old plain note", "Bank", "legacyhash1"] });
r = await call("/api/transactions?q=legacyplain"); ok(r.j.items.length === 1 && r.j.items[0].merchant === "LegacyPlainShop", "old plain-text rows still read fine (no break after upgrade)");
r = await call("/api/security"); ok(r.j.plaintextFields >= 2, "status shows the plain-text legacy fields", r.j.plaintextFields);
r = await call("/api/admin/encrypt-existing", null, "POST"); ok(r.s === 401, "backfill refuses without the secret");
r = await call("/api/admin/encrypt-existing", null, "POST", { Authorization: "Bearer wrong" }); ok(r.s === 401, "backfill refuses a wrong secret");
r = await call("/api/admin/encrypt-existing", null, "POST", { Authorization: `Bearer ${CRON}` }); ok(r.s === 200 && r.j.applied === false && r.j.report["transactions.merchant"].plaintext === 1, "dry run reports without changing anything", JSON.stringify(r.j));
ok(String((await raw("SELECT merchant FROM transactions WHERE hash = 'legacyhash1'"))[0].merchant) === "LegacyPlainShop", "dry run left the row untouched");
r = await call("/api/admin/encrypt-existing?apply=1", null, "POST", { Authorization: `Bearer ${CRON}` }); ok(r.s === 200 && r.j.applied === true && r.j.report["transactions.merchant"].encrypted === 1 && r.j.report["transactions.merchant"].failed === 0, "apply encrypts the legacy row", JSON.stringify(r.j.report["transactions.merchant"]));
const lg = (await raw("SELECT merchant, note FROM transactions WHERE hash = 'legacyhash1'"))[0]; ok(String(lg.merchant).startsWith("enc1:") && !/LegacyPlain|old plain/.test(JSON.stringify(lg)), "legacy row is now ciphertext");
r = await call("/api/transactions?q=legacyplain"); ok(r.j.items.length === 1 && r.j.items[0].merchant === "LegacyPlainShop", "and still reads back correctly");
r = await call("/api/admin/encrypt-existing?apply=1", null, "POST", { Authorization: `Bearer ${CRON}` }); ok(Object.values(r.j.report).every((x) => x.plaintext === 0), "second run is a no-op (idempotent)");
r = await call("/api/security"); ok(r.j.plaintextFields === 0, "nothing left in plain text");

console.log("Tampering + isolation");
await db.execute({ sql: "UPDATE wallets SET handle = ? WHERE user_id = ?", args: [(await raw("SELECT handle FROM transactions WHERE user_id = ? AND handle IS NOT NULL", [uid]).catch(() => [])).length ? "" : String((await raw("SELECT merchant FROM transactions WHERE user_id = ? LIMIT 1", [uid]))[0].merchant), uid] });
r = await call("/api/crud/wallets"); ok(r.s === 200 && r.j.items[0].handle === "[unreadable]", "a value copied into another column is refused (shows [unreadable], no crash)");

console.log("Security headers");
r = await call("/login"); const H = (k) => r.h.get(k) || "";
ok(/default-src 'self'/.test(H("content-security-policy")) && /frame-ancestors 'none'/.test(H("content-security-policy")), "Content-Security-Policy set");
ok(/max-age=\d+/.test(H("strict-transport-security")) && H("x-content-type-options") === "nosniff" && H("x-frame-options") === "DENY" && !!H("referrer-policy") && !!H("permissions-policy"), "HSTS, nosniff, frame deny, referrer + permissions policies set");
r = await call("/api/profile"); ok(/no-store/.test(H("cache-control")), "API responses are not cacheable");
ok(!r.h.get("x-powered-by"), "framework banner hidden");

await call("/api/export", null, "DELETE");
ok((await raw("SELECT COUNT(*) c FROM user_keys WHERE user_id = ?", [uid]))[0].c === 0, "deleting the account also deletes the user's key");
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
