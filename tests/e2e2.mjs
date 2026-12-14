const BASE = process.env.BASE || "http://localhost:3100", PASS = process.env.PASSCODE, CRON = process.env.CRON_SECRET;
let pass = 0, fail = 0, jar = "";
const ok = (c, m, x) => { if (c) { pass++; console.log("  ok  ", m); } else { fail++; console.log("  FAIL", m, x ?? ""); } };
const call = async (p, body, method = body ? "POST" : "GET", headers = {}) => {
  const r = await fetch(BASE + p, { method, redirect: "manual", headers: { "Content-Type": "application/json", cookie: jar, ...headers }, body: body ? JSON.stringify(body) : undefined });
  for (const c of r.headers.getSetCookie?.() ?? []) jar = c.split(";")[0];
  const text = await r.text(); let j = {}; try { j = JSON.parse(text); } catch {}
  return { s: r.status, j, text };
};
const email = `v2check${Date.now()}@example.com`;
const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const dom = Number(today.slice(8, 10));
console.log("Phase 1-5 features");
let r = await call("/api/auth/signup", { name: "Neha Rao", email, password: "v2-check-pass-9", passcode: PASS }); ok(r.s === 200, "signup");
r = await call("/api/goals-plan"); ok(r.s === 403 && r.j.onboarding, "goal planner blocked before onboarding");
r = await call("/api/profile", { fullName: "Neha Rao", dob: "2003-05-01", city: "Pune", employmentType: "student", profession: "Student", sector: "education", monthlyIncome: 0, otherIncome: 15000, rent: 0, essentials: 6000, liquidSavings: 20000, dependents: 0 }, "PUT");
if (r.s !== 200) r = await call("/api/profile", { fullName: "Neha Rao", dob: "1994-05-01", city: "Pune", employmentType: "salaried_private", profession: "Engineer", sector: "it_software", monthlyIncome: 90000, rent: 20000, essentials: 15000, liquidSavings: 100000 }, "PUT");
ok(r.s === 200, "onboarded", r.text.slice(0, 120));
const fut = (m) => new Date(Date.now() + m * 30.4 * 864e5).toISOString().slice(0, 10);
r = await call("/api/crud/goals", { name: "Laptop", target: 60000, saved: 5000, target_date: fut(6), kind: "one_time", priority: 1, repeat_months: 0 }); ok(r.s === 200, "one-time goal saved with priority");
r = await call("/api/crud/goals", { name: "College fee", target: 40000, saved: 0, target_date: fut(4), kind: "recurring", priority: 1, repeat_months: 6 }); ok(r.s === 200, "recurring fee goal saved");
r = await call("/api/crud/goals", { name: "Bad", target: 1, saved: 0, target_date: fut(4), kind: "weekly", priority: 1 }); ok(r.s === 400, "invalid goal type rejected");
r = await call("/api/crud/goals", { name: "Bad2", target: 1000, saved: 0, target_date: fut(4), kind: "recurring", priority: 1, repeat_months: 0 }); ok(r.s === 400, "recurring without interval rejected");
r = await call("/api/goals-plan"); ok(r.s === 200 && r.j.items.length === 2 && typeof r.j.budget === "number" && r.j.ideas.length > 0, "goal plan: items, budget, income ideas", r.text.slice(0, 150));
ok(r.j.items[0].priority <= r.j.items[1].priority, "ordered by priority");
ok(r.j.items.every((g) => g.nextDue >= today || g.status === "done"), "recurring fee rolled to its next due date");

r = await call("/api/factfind"); ok(r.s === 200 && r.j.completeness.pct === 0 && r.j.next.length > 0, "interview starts at 0%");
r = await call("/api/factfind", { id: "expectedRaisePct", value: 12 }, "PUT"); ok(r.s === 200 && r.j.completeness.pct > 0, "answer saved, completeness rises");
r = await call("/api/factfind", { id: "expectedRaisePct", value: -5 }, "PUT"); ok(r.s === 400, "invalid answer rejected");
r = await call("/api/factfind", { id: "nonsense", value: 1 }, "PUT"); ok(r.s === 400, "unknown question rejected");
r = await call("/api/goals-plan"); ok(r.j.raiseScenario && r.j.raiseScenario.raisePct === 12, "January raise scenario uses the answer");
r = await call("/api/factfind", { prefs: { emailReminders: false } }, "PUT"); ok(r.j.prefs.emailReminders === false, "email preference saved");
r = await call("/api/factfind", { prefs: { emailReminders: true } }, "PUT");

r = await call("/api/crud/sips", { name: "Nifty 50 index", amount: 500, day: dom, start_date: fut(-3), instrument: "Index fund" }); ok(r.s === 200, "SIP due today created", r.text.slice(0, 100));
r = await call("/api/crud/holdings", { symbol: "TCS", qty: 2, avg_price: 3000, target_price: 4500, stop_pct: 10, trail_pct: 12, buy_date: "2025-01-02" }); ok(r.s === 200, "holding with exit rules saved");
r = await call("/api/crud/holdings", { symbol: "INFY", qty: 1, avg_price: 1500, stop_pct: 95 }); ok(r.s === 400, "absurd stop-loss rejected");
r = await call("/api/digest"); ok(r.s === 200 && r.j.sipsToday.length === 1 && r.j.sipsToday[0].status === "asked", "digest lists the SIP due today", r.text.slice(0, 160));
ok(Array.isArray(r.j.missedSips) && Array.isArray(r.j.alerts) && Array.isArray(r.j.news) && Array.isArray(r.j.goalsDue), "digest has every list the Home card reads");
ok(/not recommendations/i.test(r.j.disclaimer ?? ""), "digest carries the not-advice note");
r = await call("/api/sip-checks", { sip_id: r.j.sipsToday[0].sipId, status: "done" }, "PATCH"); ok(r.s === 200, "SIP marked done in app");
r = await call("/api/digest"); ok(r.j.sipsToday[0].status === "done", "status persists");
r = await call("/api/sip-checks", { sip_id: 999999, status: "done" }, "PATCH"); ok(r.s === 404, "cannot confirm someone else's / missing SIP");
r = await call("/api/sip-checks", { sip_id: 1, status: "hack" }, "PATCH"); ok(r.s === 400, "bad status rejected");

// token link flow (GET page is harmless, POST changes)
const chk = await call("/api/sip-checks"); ok(chk.s === 200 && chk.j.items.length >= 1, "check history listed");
const page = await fetch(BASE + "/sip-confirm?t=" + "0".repeat(48)); const html = await page.text(); ok(page.status === 200 && /not valid/i.test(html), "confirm page rejects an unknown token");
const bad = await fetch(BASE + "/api/sip-confirm", { method: "POST", body: new URLSearchParams({ t: "zz", a: "done" }), redirect: "manual" }); ok(bad.status === 303 && /r=invalid/.test(bad.headers.get("location") || ""), "malformed token refused");

r = await call("/api/invest-plan?amount=50"); ok(r.j.ok === false && r.j.errors.length, "₹50 refused (min ₹100)");
r = await call("/api/invest-plan?amount=100"); ok(r.s === 200 && r.j.ok && r.j.split.equity + r.j.split.debt + r.j.split.gold === 100, "₹100 accepted, split adds up", r.text.slice(0, 120));
r = await call("/api/invest-plan?amount=abc"); ok(r.s === 400, "non-numeric amount refused");

r = await call("/api/advisor", { question: "Is it a good time to buy TCS?" }); ok(r.s === 200 && /can.?t|won.?t|not able|don.?t (tell|recommend)|not (a )?recommend|unable/i.test(r.j.answer ?? ""), "advisor still declines buy/sell timing", String(r.j.answer).slice(0, 120));

r = await call("/api/cron/daily"); ok(r.s === 401, "cron refuses without secret");
r = await call("/api/cron/daily", null, "GET", { Authorization: "Bearer nope" }); ok(r.s === 401, "cron refuses wrong secret");
if (CRON) { r = await call("/api/cron/daily?dry=1", null, "GET", { Authorization: `Bearer ${CRON}` }); ok(r.s === 200 && r.j.users >= 1 && r.j.dry === true, "cron dry run works", r.text.slice(0, 160)); }
if (!process.env.BASE) { r = await call("/api/email/test", {}, "POST"); ok(r.s === 200 && r.j.sent === false && /RESEND|set up/i.test(r.j.reason ?? ""), "test email explains it isn't configured (no key set)"); }

r = await call("/api/transactions", { date: today, merchant: "EditMeShop", amount: 100, type: "expense" }); const tid = r.j.id; ok(r.s === 200, "txn created for edit test");
r = await call("/api/transactions", { id: tid, merchant: "Renamed Shop", amount: 250, date: today, type: "expense", category: "Shopping", note: "n1" }, "PATCH"); ok(r.s === 200, "transaction fully editable");
r = await call("/api/transactions?q=renamed"); ok(r.j.items.length === 1 && r.j.items[0].amount === 250 && r.j.items[0].note === "n1", "edits persisted (decrypted on read)");
r = await call("/api/transactions", { id: tid, amount: -5 }, "PATCH"); ok(r.s === 400, "negative amount rejected");
r = await call("/api/transactions", { id: tid, date: "yesterday" }, "PATCH"); ok(r.s === 400, "bad date rejected");
r = await call("/api/transactions", { id: 987654, amount: 5 }, "PATCH"); ok(r.s === 404, "cannot edit a missing or someone else's transaction");
r = await call("/api/profile"); const pr = r.j.profile; r = await call("/api/profile", { ...pr, monthlyIncome: 120000, essentials: 21000 }, "PUT"); ok(r.s === 200 && r.j.plan.income >= 120000 && r.j.plan.needs >= 21000, "income and essentials update recalculates the plan");
r = await call("/api/profile", { ...pr, rent: -5 }, "PUT"); ok(r.s === 400, "invalid expense rejected");
r = await call("/does-not-exist"); ok(r.s === 404, "unknown page gives 404");
for (const p of ["/manifest.webmanifest", "/logo.svg", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png"]) { const x = await fetch(BASE + p); ok(x.status === 200, `${p} served`); }
r = await call("/api/export", null, "DELETE"); ok(r.s === 200, "cleanup: test account deleted");
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
