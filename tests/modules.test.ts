import { describe, it, expect } from "vitest";
import { QUESTIONS, completeness, nextQuestions, validateAnswer, riskScore, adviceFromAnswers } from "@/lib/interview";
import { exitStatus, investAmountPlan } from "@/lib/exits";
import { parseNewsRss } from "@/lib/live";
import { buildDigestEmail, hasDigestContent, mailConfigured, sendMail } from "@/lib/mail";
import { normalizeProfile } from "@/lib/finance";

const prof = normalizeProfile({ fullName: "A", dob: "1995-01-01", employmentType: "salaried_private", profession: "Dev", sector: "it_software", monthlyIncome: 100000, riskTolerance: "medium", totalDebt: 100000, healthInsurance: false });

describe("interview", () => {
  it("starts at 0%, grows as answered, asks the most valuable first", () => {
    expect(completeness({}).pct).toBe(0);
    const n = nextQuestions({}, 2); expect(n[0].weight).toBeGreaterThanOrEqual(n[1].weight);
    expect(completeness({ loanRate: 10 }).pct).toBeGreaterThan(0);
    const all = Object.fromEntries(QUESTIONS.map((q) => [q.id, q.type === "bool" ? true : q.type === "choice" ? q.options![0].value : 1]));
    expect(completeness(all).pct).toBe(100); expect(nextQuestions(all)).toEqual([]);
  });
  it("validates answers", () => {
    const num = QUESTIONS.find((q) => q.id === "loanRate")!, ch = QUESTIONS.find((q) => q.id === "taxRegime")!, b = QUESTIONS.find((q) => q.id === "cardRevolve")!;
    expect(validateAnswer(num, "12.5")).toBe(12.5); expect(validateAnswer(num, -1)).toBeNull(); expect(validateAnswer(num, 500)).toBeNull(); expect(validateAnswer(num, "abc")).toBeNull(); expect(validateAnswer(num, "")).toBeNull();
    expect(validateAnswer(ch, "old")).toBe("old"); expect(validateAnswer(ch, "hack")).toBeNull();
    expect(validateAnswer(b, true)).toBe(true); expect(validateAnswer(b, "x")).toBeNull();
  });
  it("scores risk comfort", () => {
    expect(riskScore({})).toBeNull();
    expect(riskScore({ riskReaction: "sell_all", horizon: "short", experience: "none" })!.level).toBe("low");
    expect(riskScore({ riskReaction: "buy_more", horizon: "long", experience: "experienced" })!.level).toBe("high");
  });
  it("turns answers into advice", () => {
    const t = adviceFromAnswers(prof, { loanRate: 14, cardRevolve: true, taxRegime: "old", section80C: 50000, employerCover: true, riskReaction: "buy_more", horizon: "long", experience: "experienced", bigExpense12m: true }).map((a) => a.text).join("\n");
    expect(t).toMatch(/14%/); expect(t).toMatch(/credit-card/); expect(t).toMatch(/1,00,000/); expect(t).toMatch(/employer/); expect(t).toMatch(/suggest high/); expect(t).toMatch(/goal/);
  });
});

describe("exit rules (user-defined)", () => {
  const h = { symbol: "ABC", qty: 10, avg_price: 100, target_price: 150, stop_pct: 10, trail_pct: 15, buy_date: "2026-01-05", peak_price: 140 };
  it("fires target", () => expect(exitStatus(h, 155, "2026-12-14").alerts.some((a) => a.kind === "target")).toBe(true));
  it("fires stop-loss", () => expect(exitStatus(h, 89, "2026-12-14").alerts.some((a) => a.kind === "stop")).toBe(true));
  it("fires trailing stop from the peak", () => {
    const s = exitStatus(h, 118, "2026-12-14"); // peak 140 -> trail 119
    expect(s.alerts.some((a) => a.kind === "trail")).toBe(true); expect(s.newPeak).toBe(140);
  });
  it("tracks a new peak", () => expect(exitStatus(h, 145, "2026-12-14").newPeak).toBe(145));
  it("reminds before the 1-year mark only when in profit", () => {
    expect(exitStatus({ ...h, target_price: 0, stop_pct: 0, trail_pct: 0 }, 120, "2026-12-14").alerts.some((a) => a.kind === "longterm")).toBe(true);
    expect(exitStatus({ ...h, target_price: 0, stop_pct: 0, trail_pct: 0 }, 90, "2026-12-14").alerts.some((a) => a.kind === "longterm")).toBe(false);
  });
  it("is quiet when nothing triggers and never says buy/sell", () => {
    const s = exitStatus({ ...h, buy_date: "2026-11-01", peak_price: 0 }, 110, "2026-12-14"); expect(s.alerts).toEqual([]);
    const all = exitStatus(h, 89, "2026-12-14").alerts.concat(exitStatus(h, 155, "2026-12-14").alerts).map((a) => a.text).join(" ");
    expect(all).not.toMatch(/\b(you should (buy|sell)|buy now|sell now)\b/i);
  });
});

describe("invest amount (min ₹100)", () => {
  const base = { allocation: { equity: 60, debt: 30, gold: 10 }, monthlyBudget: 5000, efFundedPct: 100 };
  it("rejects below ₹100", () => expect(investAmountPlan({ ...base, amount: 99 }).ok).toBe(false));
  it("splits ₹100 using the suggested mix", () => {
    const p = investAmountPlan({ ...base, amount: 100 }); expect(p.ok).toBe(true);
    expect(p.split).toEqual({ equity: 60, gold: 10, debt: 30 });
    expect(p.notes.join(" ")).toMatch(/SIP/);
  });
  it("explains that ₹100 can't buy a ₹2,500 share (whole shares only)", () => {
    const p = investAmountPlan({ ...base, amount: 100, symbol: "XYZ", price: 2500 });
    expect(p.stock!.shares).toBe(0); expect(p.stock!.warning).toMatch(/single share/);
  });
  it("computes whole shares and concentration", () => {
    const p = investAmountPlan({ ...base, amount: 5000, symbol: "XYZ", price: 480, portfolioTotal: 10000, existingSymbolValue: 0 });
    expect(p.stock!.shares).toBe(10); expect(p.stock!.cost).toBe(4800); expect(p.stock!.leftover).toBe(200); expect(p.stock!.warning).toMatch(/20%/);
  });
  it("warns about a thin emergency fund and an over-budget amount", () => {
    const t = investAmountPlan({ ...base, amount: 9000, efFundedPct: 10 }).notes.join(" ");
    expect(t).toMatch(/10% funded/); expect(t).toMatch(/more than the/);
  });
});

describe("news + mail", () => {
  it("parses Google News RSS", () => {
    const xml = `<rss><channel><item><title><![CDATA[Reliance profit up - Mint]]></title><link>https://n.example/a</link><pubDate>Mon, 14 Dec 2026 05:00:00 GMT</pubDate><source url="https://livemint.com">Mint</source></item><item><title>bad</title><link>javascript:alert(1)</link></item></channel></rss>`;
    const n = parseNewsRss(xml); expect(n).toHaveLength(1); expect(n[0]).toMatchObject({ title: "Reliance profit up", source: "Mint", link: "https://n.example/a" });
  });
  it("builds a SIP-day email and escapes HTML", () => {
    const d = { name: "Asha <b>", date: "2026-12-14", appUrl: "https://x.app", sips: [{ name: "Fund <script>", amount: 5000, confirmUrl: "https://x.app/sip-confirm?t=abc" }], missedSips: [], goalsDue: [{ name: "Semester fee", amount: 60000, due: "2027-01-05", monthly: 12000 }], alerts: ["ABC hit your target"], safeToSpend: { perDay: 400, remaining: 6000 } };
    const e = buildDigestEmail(d);
    expect(e.subject).toMatch(/SIP/); expect(e.html).not.toMatch(/<script>/); expect(e.html).toMatch(/sip-confirm\?t=abc/); expect(e.text).toMatch(/Semester fee/);
    expect(hasDigestContent(d)).toBe(true); expect(hasDigestContent({ ...d, sips: [], goalsDue: [], alerts: [] })).toBe(false);
  });
  it("reports clearly when email isn't configured", async () => {
    const old = process.env.RESEND_API_KEY; delete process.env.RESEND_API_KEY;
    expect(mailConfigured()).toBe(false);
    const r = await sendMail("a@b.c", "s", "h", "t"); expect(r.sent).toBe(false); expect(r.reason).toMatch(/RESEND_API_KEY/);
    if (old) process.env.RESEND_API_KEY = old;
  });
});

import { pickSymbols, wantsLiveData } from "@/lib/advisorLive";
import { isTradeAdviceRequest } from "@/lib/advisor";
describe("advisor live-data routing", () => {
  it("finds tickers, ignores common words", () => {
    expect(pickSymbols("What is happening with TCS and RELIANCE? My SIP is fine", [])).toEqual(["TCS", "RELIANCE"]);
    expect(pickSymbols("How is my portfolio doing?", ["infy", "hdfcbank"])).toEqual(["INFY", "HDFCBANK"]);
  });
  it("only fetches live data when relevant", () => {
    expect(wantsLiveData("How much should I save for my emergency fund?", [])).toBe(false);
    expect(wantsLiveData("Any market news today?", [])).toBe(true);
  });
  it("still refuses timing / buy / sell questions about stocks", () => {
    for (const q of ["Is it a good time to buy INFY stock?", "Should I add more to my shares?", "Is TCS worth buying now?", "What's the exit point for my stock?"]) expect(isTradeAdviceRequest(q)).toBe(true);
    for (const q of ["What's the latest news on TCS?", "Can I afford a 40k phone?"]) expect(isTradeAdviceRequest(q)).toBe(false);
  });
});
