import { describe, it, expect } from "vitest";
import { instalmentDates, parseNavs, simulateNav, simulateAssumed, analyzeSip, sipInsights, monthsBetween } from "@/lib/sip";

const today = "2026-12-14";
describe("instalment dates", () => {
  it("one per month on the SIP day, never in the future", () => {
    const d = instalmentDates("2026-01-05", 5, today);
    expect(d[0]).toBe("2026-01-05"); expect(d[d.length - 1]).toBe("2026-12-05"); expect(d).toHaveLength(12);
  });
  it("skips this month if SIP day hasn't happened", () => {
    expect(instalmentDates("2026-10-01", 20, "2026-12-14")).toEqual(["2026-10-20", "2026-11-20"]);
  });
  it("starts at the next SIP day when start is after it", () => {
    expect(instalmentDates("2026-01-20", 5, today)[0]).toBe("2026-02-05");
  });
  it("future start and bad input give none", () => {
    expect(instalmentDates("2027-01-01", 5, today)).toEqual([]);
    expect(instalmentDates("garbage", 5, today)).toEqual([]);
  });
});

describe("NAV replay", () => {
  const navs = parseNavs([{ date: "05-03-2026", nav: "12" }, { date: "05-02-2026", nav: "11" }, { date: "05-01-2026", nav: "10" }, { date: "bad", nav: "x" }]);
  it("parses dd-mm-yyyy newest-first into ascending ISO and drops junk", () => {
    expect(navs.map((n) => n.date)).toEqual(["2026-01-05", "2026-02-05", "2026-03-05"]);
  });
  it("buys units at each NAV and values at latest", () => {
    const s = simulateNav(1000, ["2026-01-05", "2026-02-05", "2026-03-05"], navs, today);
    expect(s.invested).toBe(3000);
    expect(s.units).toBeCloseTo(100 + 1000 / 11 + 1000 / 12, 6);
    expect(s.value).toBeCloseTo(s.units * 12, 1);
    expect(s.skipped).toBe(0);
  });
  it("skips instalments before the fund existed", () => {
    const s = simulateNav(1000, ["2025-12-05", "2026-01-05"], navs, today);
    expect(s.skipped).toBe(1); expect(s.invested).toBe(1000);
  });
  it("uses the next available NAV when the exact day is a holiday", () => {
    const s = simulateNav(1100, ["2026-02-06"], navs, today);
    expect(s.units).toBeCloseTo(1100 / 12, 6);
  });
});

describe("assumed-return estimate", () => {
  it("12% for 12 monthly instalments is a bit above invested", () => {
    const d = instalmentDates("2026-01-05", 5, today);
    const a = simulateAssumed(10000, d, 12, today);
    expect(a.invested).toBe(120000);
    expect(a.value).toBeGreaterThan(120000); expect(a.value).toBeLessThan(130000);
  });
  it("0% means value equals invested", () => {
    const d = instalmentDates("2026-01-05", 5, today);
    expect(simulateAssumed(1000, d, 0, today).value).toBe(12000);
  });
});

describe("analyzeSip", () => {
  const sip = { id: 1, name: "Test SIP", amount: 1000, day: 5, start_date: "2024-01-05" };
  const rising = Array.from({ length: 36 }, (_, i) => { const d = new Date(Date.UTC(2024, i, 5)); return { date: d.toISOString().slice(0, 10), nav: 10 * Math.pow(1.01, i) }; });
  it("uses NAV when provided and computes a positive XIRR for a rising fund", () => {
    const a = analyzeSip(sip, rising, { scheme_category: "Index Funds" }, today);
    expect(a.method).toBe("nav"); expect(a.gain).toBeGreaterThan(0); expect(a.xirr).toBeGreaterThan(0); expect(a.xirrReliable).toBe(true);
    expect(a.series[a.series.length - 1].date).toBe(today);
  });
  it("counts only instalments after the fund launched, and measures history from the first one", () => {
    const late = Array.from({ length: 6 }, (_, i) => { const d = new Date(Date.UTC(2026, 5 + i, 5)); return { date: d.toISOString().slice(0, 10), nav: 10 + i }; });
    const a = analyzeSip(sip, late, null, today);
    expect(a.skipped).toBeGreaterThan(20); expect(a.instalments).toBe(7); expect(a.invested).toBe(7000);
    expect(a.months).toBeLessThan(8); expect(a.xirrReliable).toBe(false);
  });
  it("uses the user's own value when no fund is linked", () => {
    const a = analyzeSip({ ...sip, start_date: "2026-01-05", invested: 12000, current_value: 13000 }, null, null, today);
    expect(a.method).toBe("entered"); expect(a.invested).toBe(12000); expect(a.value).toBe(13000); expect(a.gain).toBe(1000);
  });
  it("falls back to an assumed rate and does not fake an XIRR", () => {
    const a = analyzeSip(sip, null, null, today, 12);
    expect(a.method).toBe("assumed"); expect(a.xirr).toBeNull(); expect(a.assumedRate).toBe(12);
  });
  it("future start has zero instalments", () => {
    const a = analyzeSip({ ...sip, start_date: "2027-05-05" }, null, null, today);
    expect(a.instalments).toBe(0); expect(a.invested).toBe(0);
  });
  it("monthsBetween is ~12 for a year", () => expect(Math.round(monthsBetween("2025-12-14", "2026-12-14"))).toBe(12));
});

describe("insights", () => {
  const mk = (o: any = {}) => ({ id: 1, name: "Fund A", method: "nav", instalments: 40, months: 40, invested: 40000, value: 40500, gain: 500, gainPct: 1.2, xirr: 0.02, xirrReliable: true, skipped: 0, series: [], ...o });
  const sip = { id: 1, name: "Fund A", amount: 1000, day: 5, start_date: "2023-08-05" };
  it("warns when return is below inflation", () => {
    expect(sipInsights([mk()] as any, [sip], { planInvest: 5000, efFundedPct: 100 }).some((i) => i.tone === "warn" && /inflation/.test(i.text))).toBe(true);
  });
  it("praises a return above FD and inflation", () => {
    expect(sipInsights([mk({ xirr: 0.14 })] as any, [sip], { planInvest: 5000, efFundedPct: 100 }).some((i) => i.tone === "good" && /ahead/.test(i.text))).toBe(true);
  });
  it("flags Regular plans", () => {
    expect(sipInsights([mk({ fundName: "XYZ Fund - Regular Plan - Growth" })] as any, [sip], { planInvest: 5000, efFundedPct: 100 }).some((i) => /Regular plan/.test(i.text))).toBe(true);
    expect(sipInsights([mk({ fundName: "XYZ Fund - Direct Plan - Growth" })] as any, [sip], { planInvest: 5000, efFundedPct: 100 }).some((i) => /Regular plan/.test(i.text))).toBe(false);
  });
  it("tells you when your plan says build the emergency fund first", () => {
    expect(sipInsights([mk()] as any, [sip], { planInvest: 0, efFundedPct: 12 }).some((i) => /emergency fund first/.test(i.text))).toBe(true);
  });
  it("shows the step-up what-if and room to raise", () => {
    const t = sipInsights([mk({ xirr: 0.14 })] as any, [sip], { planInvest: 5000, efFundedPct: 100 }).map((i) => i.text).join("\n");
    expect(t).toMatch(/10% every year/); expect(t).toMatch(/raise SIPs by up to/);
  });
  it("never names a fund to buy", () => {
    const t = sipInsights([mk()] as any, [sip], { planInvest: 5000, efFundedPct: 100 }).map((i) => i.text).join(" ");
    expect(t).not.toMatch(/\b(buy|switch to|invest in)\b [A-Z]/);
  });
});
