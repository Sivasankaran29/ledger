const BASE = process.env.BASE || "http://localhost:3100";
let pass = 0, fail = 0;
const ok = (c, m, extra) => { if (c) { pass++; console.log("  ok  ", m); } else { fail++; console.log("  FAIL", m, extra ?? ""); } };

class Client {
  jar = "";
  async req(path, { method = "GET", body, redirect = "manual" } = {}) {
    const r = await fetch(BASE + path, { method, redirect, headers: { ...(body ? { "Content-Type": "application/json" } : {}), cookie: this.jar }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.getSetCookie?.() ?? [];
    for (const c of sc) { const [kv] = c.split(";"); const [k, v] = kv.split("="); const rest = this.jar.split("; ").filter((x) => x && !x.startsWith(k + "=")); this.jar = (v ? [...rest, kv] : rest).join("; "); }
    let j = null; const t = await r.text(); try { j = JSON.parse(t); } catch {}
    return { status: r.status, j, text: t, loc: r.headers.get("location") };
  }
}
const profile = (o = {}) => ({ fullName: "Asha Rao", dob: "1996-05-10", city: "Bengaluru", state: "Karnataka", maritalStatus: "single", dependents: 0, employmentType: "salaried_private", profession: "Software Engineer", sector: "it_software", experienceYears: 5, incomeStability: "fixed", monthlyIncome: 100000, otherIncome: 0, rent: 25000, emi: 0, essentials: 20000, payday: 1, liquidSavings: 45000, investments: 200000, totalDebt: 0, healthInsurance: true, healthCover: 500000, termInsurance: false, riskTolerance: "medium", goals: ["Build emergency fund"], ...o });
const thisMonth = new Date().toISOString().slice(0, 7);
const d = (day) => `${String(day).padStart(2, "0")}/${thisMonth.slice(5)}/${thisMonth.slice(0, 4)}`;

const PASS = process.env.PASSCODE || "";
const a = new Client(), b = new Client(), anon = new Client();

console.log("Access control");
let r = await anon.req("/api/overview"); ok(r.status === 401, "anonymous API call is 401");
r = await anon.req("/"); ok(r.status >= 300 && r.status < 400 && r.loc?.includes("/login"), "home redirects anonymous to /login", r.status + " " + r.loc);
r = await anon.req("/onboarding"); ok(r.loc?.includes("/login"), "onboarding redirects anonymous to /login");

console.log("Signup + forced onboarding");
if (PASS) {
  r = await anon.req("/api/auth/signup", { method: "POST", body: { name: "Eve", email: "eve@example.com", password: "longenough1" } }); ok(r.status === 403, "signup without passcode rejected");
  r = await anon.req("/api/auth/signup", { method: "POST", body: { name: "Eve", email: "eve@example.com", password: "longenough1", passcode: PASS + "x" } }); ok(r.status === 403, "signup with wrong passcode rejected");
}
r = await a.req("/api/auth/signup", { method: "POST", body: { name: "Asha Rao", email: "asha@example.com", password: "short", passcode: PASS } }); ok(r.status === 400, "weak password rejected");
r = await a.req("/api/auth/signup", { method: "POST", body: { name: "Asha Rao", email: "not-an-email", password: "longenough1", passcode: PASS } }); ok(r.status === 400, "bad email rejected");
r = await a.req("/api/auth/signup", { method: "POST", body: { name: "Asha Rao", email: "asha@example.com", password: "correct horse 1", passcode: PASS } }); ok(r.status === 200 && r.j.onboarded === false, "signup ok, not onboarded");
r = await anon.req("/api/auth/signup", { method: "POST", body: { name: "X", email: "ASHA@example.com", password: "correct horse 1", passcode: PASS } }); ok(r.status === 409, "duplicate email (case-insensitive) rejected");
r = await a.req("/api/overview"); ok(r.status === 403 && r.j.onboarding === true, "data API blocked until onboarding done");
r = await a.req("/api/transactions"); ok(r.status === 403, "transactions blocked until onboarding");
r = await a.req("/"); ok(r.loc?.includes("/onboarding"), "home redirects new user to /onboarding", r.loc);
r = await a.req("/onboarding"); ok(r.status === 200 && r.text.includes("Let's set you up") || r.text.includes("set you up"), "onboarding page renders");

console.log("Profile validation");
r = await a.req("/api/profile", { method: "PUT", body: profile({ fullName: "" }) }); ok(r.status === 400, "missing name rejected");
r = await a.req("/api/profile", { method: "PUT", body: profile({ sector: "bogus" }) }); ok(r.status === 400, "invalid sector rejected");
r = await a.req("/api/profile", { method: "PUT", body: profile({ dob: "2020-01-01" }) }); ok(r.status === 400, "under-age rejected");
r = await a.req("/api/profile", { method: "PUT", body: profile({ monthlyIncome: 0 }) }); ok(r.status === 400, "zero income rejected for salaried");
r = await a.req("/api/profile", { method: "PUT", body: profile() }); ok(r.status === 200 && r.j.emergency.months >= 3, "valid profile saved", JSON.stringify(r.j).slice(0, 200));
const monthsIT = r.j.emergency.months;
ok(r.j.emergency.target === monthsIT * 45000, "emergency target = months x essentials");

console.log("Profession drives the plan (second user: government clerk vs freelancer)");
await b.req("/api/auth/signup", { method: "POST", body: { name: "Ravi", email: "ravi@example.com", password: "another good pw", passcode: PASS } });
r = await b.req("/api/profile", { method: "PUT", body: profile({ fullName: "Ravi K", employmentType: "freelancer", sector: "media_entertainment", incomeStability: "variable", dependents: 2, healthInsurance: false }) });
ok(r.status === 200 && r.j.emergency.months > monthsIT, `freelancer needs more months (${r.j.emergency.months}) than IT employee (${monthsIT})`);
r = await a.req("/"); ok(r.status === 200, "onboarded user can open dashboard");

console.log("Import");
const csv = `Date,Narration,Debit,Credit,Balance\n${d(1)},SALARY ACME CORP,,100000,150000\n${d(2)},UPI-ZOMATO-884422,450.50,,149549\n${d(3)},UPI-BIGBASKET,2300,,147249\n${d(4)},Netflix.com,649,,146600\n${d(5)},HDFC HOME LOAN EMI,18000,,128600\nbad,row,x,,`;
r = await a.req("/api/import", { method: "POST", body: { kind: "csv", text: csv } }); ok(r.status === 200 && r.j.added === 5 && r.j.skipped === 1, "CSV imported (5 added, 1 bad row skipped)", JSON.stringify(r.j));
r = await a.req("/api/import", { method: "POST", body: { kind: "csv", text: csv } }); ok(r.j.added === 0 && r.j.duplicates === 5, "re-import skips duplicates", JSON.stringify(r.j));
r = await a.req("/api/import", { method: "POST", body: { kind: "sms", text: `Rs.1,250.00 debited from A/c XX1234 on ${d(6).replace(/\//g, "-")} to VPA swiggy@icici. UPI Ref 1234` } }); ok(r.status === 200 && r.j.added === 1, "SMS imported", JSON.stringify(r.j));
r = await a.req("/api/import", { method: "POST", body: { kind: "csv", text: "garbage" } }); ok(r.status === 400, "garbage import rejected cleanly");
r = await a.req("/api/transactions?month=" + thisMonth); ok(r.j.items.length === 6, "6 transactions stored", String(r.j.items?.length));
ok(r.j.items.some((t) => t.merchant.toLowerCase().includes("zomato") && t.category === "Food & Dining"), "Zomato auto-categorised as Food & Dining");
ok(r.j.items.some((t) => t.category === "Salary" && t.type === "income"), "salary detected as income");
r = await b.req("/api/transactions?month=" + thisMonth); ok(r.j.items.length === 0, "other user sees none of them (isolation)");
r = await a.req("/api/transactions", { method: "POST", body: { date: "2026-13-45", merchant: "x", amount: 5 } }); ok(r.status === 400, "invalid manual date rejected");
r = await a.req("/api/transactions", { method: "POST", body: { date: new Date().toISOString().slice(0, 10), merchant: "Apollo Pharmacy", amount: 800 } }); ok(r.status === 200 && r.j.category === "Health", "manual add auto-categorises");

console.log("Overview");
r = await a.req("/api/overview"); const o = r.j;
ok(r.status === 200, "overview loads");
ok(o.summary.totalIncome === 100000, "income total", o.summary.totalIncome);
ok(Math.abs(o.summary.totalSpend - (450.5 + 2300 + 649 + 18000 + 1250 + 800)) < 0.01, "spend total adds up", o.summary.totalSpend);
ok(o.plan.income === 100000 && o.plan.needs === 45000, "plan uses profile income & essentials");
ok(o.emergency.current === 45000, "emergency fund starts from profile savings");
ok(["emergency", "insurance", "invest", "wants"].every((k) => typeof o.plan[k] === "number"), "plan has allocations");

console.log("Budgets, goals, SIPs, holdings");
r = await a.req("/api/budgets", { method: "PUT", body: { category: "Food & Dining", limit: 400 } }); ok(r.status === 200, "budget set");
r = await a.req("/api/budgets", { method: "PUT", body: { category: "Nope", limit: 400 } }); ok(r.status === 400, "unknown category rejected");
r = await a.req("/api/overview"); const fb = r.j.budgets.find((x) => x.category === "Food & Dining"); ok(fb && fb.status === "over", "over-budget flagged", JSON.stringify(fb));
r = await a.req("/api/crud/goals", { method: "POST", body: { name: "Goa trip", target: 60000, saved: 10000, target_date: "2027-12-01" } }); ok(r.status === 200, "goal added"); const gid = r.j.id;
r = await a.req("/api/crud/goals", { method: "POST", body: { name: "", target: 1, target_date: "2027-12-01" } }); ok(r.status === 400, "invalid goal rejected");
r = await a.req("/api/crud/sips", { method: "POST", body: { name: "Index fund", amount: 10000, day: 5, start_date: "2026-01-05" } }); ok(r.status === 200, "SIP added");
r = await a.req("/api/crud/holdings", { method: "POST", body: { symbol: "reliance", qty: 10, avg_price: 1200 } });
console.log("SIP return analysis");
r = await a.req("/api/sip-analysis"); ok(r.status === 200 && r.j.items.length === 1 && r.j.items[0].method === "assumed" && r.j.items[0].instalments >= 11, "estimate from start date to today (assumed rate, no fund linked)", JSON.stringify(r.j.items?.[0] && { m: r.j.items[0].method, n: r.j.items[0].instalments }));
ok(r.j.items[0].invested === r.j.items[0].instalments * 10000 && r.j.items[0].value > r.j.items[0].invested, "invested = instalments x amount and value grows at assumed rate");
ok(Array.isArray(r.j.insights) && r.j.insights.length > 0 && /10% every year/.test(r.j.insights.map((i) => i.text).join(" ")), "gives improvement suggestions (step-up what-if)");
r = await a.req("/api/funds?q=ab"); ok(r.status === 400, "fund search needs 3+ letters");
r = await a.req("/api/funds?q=" + encodeURIComponent("nifty 50 index direct")); const fund = r.j.items?.[0]; ok(r.status === 200 && fund && /^\d+$/.test(fund.code), "fund search finds real funds", JSON.stringify(r.j).slice(0, 120));
r = await a.req("/api/crud/sips", { method: "POST", body: { name: "Bad", amount: 100, start_date: "2025-01-05", scheme_code: "12; DROP" } }); ok(r.status === 400, "invalid fund code rejected");
if (fund) {
  r = await a.req("/api/crud/sips", { method: "POST", body: { name: fund.name, amount: 5000, day: 5, start_date: "2024-01-05", scheme_code: fund.code } }); ok(r.status === 200, "SIP linked to a real fund");
  r = await a.req("/api/sip-analysis"); const nv = r.j.items.find((x) => x.method === "nav");
  ok(!!nv && nv.instalments >= 1 && nv.value > 0 && nv.invested === nv.instalments * 5000 && nv.instalments + nv.skipped >= 30, "real NAV replay: invested/value computed", nv && JSON.stringify({ n: nv.instalments, inv: nv.invested, val: nv.value, xirr: nv.xirr }));
  ok(nv && nv.xirr !== null && nv.xirr > -0.5 && nv.xirr < 1 && nv.xirrReliable === (nv.months >= 12), "XIRR is sane; reliable only if 12+ months of actual history", nv && String(nv.xirr));
  ok(nv && nv.series.length === nv.instalments + 1 && nv.series[nv.series.length - 1].value === nv.value, "chart series ends at today's value");
}
r = await b.req("/api/sip-analysis"); ok(r.status === 200 && r.j.items.length === 0, "other user's analysis has none of my SIPs");
 ok(r.status === 200, "holding added");
r = await a.req("/api/crud/holdings"); ok(r.j.items[0].symbol === "RELIANCE", "symbol normalised to upper-case");
r = await b.req(`/api/crud/goals?id=${gid}`, { method: "DELETE" }); ok(r.status === 404, "user B cannot delete user A's goal");
r = await a.req("/api/crud/secrets"); ok(r.status === 404, "unknown resource 404");
r = await a.req("/api/overview"); ok(r.j.sipMonthly >= 10000 && r.j.portfolio.invested === 12000, "SIP + portfolio reflected in overview");
r = await a.req("/api/watch", { method: "POST", body: { symbol: "TCS", conds: [{ metric: "rsi", op: "<", value: 30 }] } }); ok(r.status === 200, "alert rule saved");
r = await a.req("/api/watch", { method: "POST", body: { symbol: "TCS", conds: [{ metric: "evil", op: "<", value: 1 }] } }); ok(r.status === 400, "invalid rule metric rejected");

console.log("Payments (UPI + HandCash)");
r = await a.req("/api/payments", { method: "POST", body: { kind: "upi", payee: "bad", amount: 100 } }); ok(r.status === 400, "invalid UPI ID rejected");
r = await a.req("/api/payments", { method: "POST", body: { kind: "upi", payee: "shop@okaxis", name: "Corner Shop", amount: 250, note: "Groceries" } }); ok(r.status === 200 && r.j.link.startsWith("upi://pay?pa=shop%40okaxis") && r.j.link.includes("am=250.00"), "UPI deep link built", r.j.link); const pid = r.j.id;
r = await b.req("/api/payments", { method: "PATCH", body: { id: pid, status: "paid" } }); ok(r.status === 404, "other user cannot confirm my payment");
r = await a.req("/api/payments", { method: "PATCH", body: { id: pid, status: "paid" } }); ok(r.status === 200, "payment marked paid");
r = await a.req("/api/payments", { method: "PATCH", body: { id: pid, status: "cancelled" } }); ok(r.status === 409, "cannot change a settled payment");
r = await a.req("/api/transactions?month=" + thisMonth + "&q=Groceries"); ok(r.j.items.some((t) => t.amount === 250 && t.method === "UPI"), "paid UPI payment recorded as spending");
await a.req("/api/crud/wallets", { method: "POST", body: { kind: "handcash", handle: "$asha", cap: 5 } });
r = await a.req("/api/crud/wallets"); ok(r.j.items[0].handle === "asha", "HandCash handle stored without $");
r = await a.req("/api/payments", { method: "POST", body: { kind: "handcash", payee: "friend", amount: 10 } }); ok(r.status === 400 && /cap/i.test(r.j.error), "HandCash spend cap enforced", r.j.error);
r = await a.req("/api/payments", { method: "POST", body: { kind: "handcash", payee: "friend", amount: 3 } }); ok(r.status === 200, "HandCash payment within cap prepared");
r = await a.req("/api/crud/wallets", { method: "POST", body: { kind: "upi", handle: "nonsense" } }); ok(r.status === 400, "bad UPI wallet rejected");

console.log("Advisor safety");
r = await a.req("/api/advisor", { method: "POST", body: { question: "Which stock should I buy now?" } }); ok(r.status === 200 && r.j.source === "policy" && /licensed|SEBI/i.test(r.j.answer), "refuses to name stocks to buy");
r = await a.req("/api/advisor", { method: "POST", body: { question: "Should I sell my Reliance shares?" } }); ok(r.j.source === "policy", "refuses sell advice");
r = await a.req("/api/advisor", { method: "POST", body: { question: "Can I afford a 5k bag?" } }); ok(r.status === 200 && r.j.answer.length > 10, "answers affordability from real data", r.j.answer);
r = await a.req("/api/advisor", { method: "POST", body: { question: "" } }); ok(r.status === 400, "empty question rejected");

console.log("Auth lifecycle");
r = await anon.req("/api/auth/login", { method: "POST", body: { email: "asha@example.com", password: "wrong password" } }); ok(r.status === 401, "wrong password rejected");
const a2 = new Client(); r = await a2.req("/api/auth/login", { method: "POST", body: { email: "asha@example.com", password: "correct horse 1" } }); ok(r.status === 200 && r.j.onboarded === true, "login works, goes straight to dashboard");
const tampered = new Client(); tampered.jar = "ledger_session=abc.def.ghi"; r = await tampered.req("/api/overview"); ok(r.status === 401, "tampered cookie rejected");
r = await a.req("/api/export"); ok(r.status === 200 && r.j.transactions.length >= 7 && r.j.profile.fullName === "Asha Rao", "export returns my data");
r = await b.req("/api/export"); ok(r.j.transactions.length === 0 && !JSON.stringify(r.j).includes("Asha"), "export contains only my data");
r = await a.req("/api/export", { method: "DELETE" }); ok(r.status === 200, "account deletion works");
r = await a2.req("/api/overview"); ok(r.status === 401 || r.status === 403, "deleted account's session no longer has access", r.status);
r = await anon.req("/api/auth/login", { method: "POST", body: { email: "asha@example.com", password: "correct horse 1" } }); ok(r.status === 401, "deleted account cannot log in");
r = await a2.req("/login"); ok(r.status === 200, "stale cookie of a deleted user can still open /login (no redirect loop)", r.status + " " + r.loc);
r = await a2.req("/signup"); ok(r.status === 200, "stale cookie can still open /signup", r.status + " " + r.loc);
r = await a2.req("/"); ok(r.status >= 300 && r.status < 400 && r.loc?.includes("/login"), "stale cookie on / goes to /login once");

await b.req("/api/export", { method: "DELETE" });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
