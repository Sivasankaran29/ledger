import { xirr, sipFutureValue, inr } from "./finance";

export type Nav = { date: string; nav: number }; // ascending, ISO dates
export type SipRow = { id: number; name: string; amount: number; day: number; start_date: string; invested?: number; current_value?: number; scheme_code?: string | null };
export type FundMeta = { scheme_name?: string; scheme_category?: string; fund_house?: string } | null;
export type Insight = { tone: "good" | "warn" | "info"; text: string };

const r2 = (n: number) => Math.round(n * 100) / 100;
const DAY = 864e5;
const t = (iso: string) => new Date(iso + "T00:00:00Z").getTime();
export const monthsBetween = (a: string, b: string) => (t(b) - t(a)) / DAY / 30.4375;

/** mfapi.in gives dd-mm-yyyy, newest first. Return ascending ISO. */
export function parseNavs(data: { date: string; nav: string }[]): Nav[] {
  const out: Nav[] = [];
  for (const d of data ?? []) {
    const m = String(d.date).match(/^(\d{2})-(\d{2})-(\d{4})$/);
    const nav = parseFloat(d.nav);
    if (m && nav > 0) out.push({ date: `${m[3]}-${m[2]}-${m[1]}`, nav });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Every SIP instalment date from the start date up to and including today. */
export function instalmentDates(start: string, day: number, today: string): string[] {
  const out: string[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || t(start) > t(today)) return out;
  const d = Math.min(28, Math.max(1, Math.floor(day) || 1));
  let y = +start.slice(0, 4), m = +start.slice(5, 7);
  for (let guard = 0; guard < 600; guard++) {
    const iso = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (t(iso) > t(today)) break;
    if (t(iso) >= t(start)) out.push(iso);
    m++; if (m > 12) { m = 1; y++; }
  }
  return out;
}

function navOnOrAfter(navs: Nav[], date: string): Nav | null {
  let lo = 0, hi = navs.length - 1, ans = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (navs[mid].date >= date) { ans = mid; hi = mid - 1; } else lo = mid + 1; }
  return ans >= 0 ? navs[ans] : null;
}

export type Point = { date: string; invested: number; value: number };

export function simulateNav(amount: number, dates: string[], navs: Nav[], today: string) {
  let units = 0, invested = 0, skipped = 0;
  const series: Point[] = [];
  const latest = navs[navs.length - 1];
  for (const d of dates) {
    if (d < navs[0].date) { skipped++; continue; } // fund did not exist yet
    const n = navOnOrAfter(navs, d) ?? latest;
    units += amount / n.nav;
    invested += amount;
    series.push({ date: d, invested: r2(invested), value: r2(units * n.nav) });
  }
  const value = units * latest.nav;
  series.push({ date: today, invested: r2(invested), value: r2(value) });
  return { invested: r2(invested), value: r2(value), units, skipped, series };
}

export function simulateAssumed(amount: number, dates: string[], annualPct: number, today: string) {
  const g = Math.pow(1 + annualPct / 100, 1 / 12);
  const at = (d: string) => dates.filter((x) => x <= d).reduce((s, x) => s + amount * Math.pow(g, monthsBetween(x, d)), 0);
  const series: Point[] = dates.map((d, i) => ({ date: d, invested: r2((i + 1) * amount), value: r2(at(d)) }));
  const value = at(today);
  series.push({ date: today, invested: r2(dates.length * amount), value: r2(value) });
  return { invested: r2(dates.length * amount), value: r2(value), series };
}

export type Analysis = {
  id: number; name: string; method: "nav" | "entered" | "assumed";
  instalments: number; months: number; invested: number; value: number; gain: number; gainPct: number;
  xirr: number | null; xirrReliable: boolean; assumedRate?: number; skipped: number; category?: string; fundName?: string; series: Point[];
};

export function analyzeSip(sip: SipRow, navs: Nav[] | null, meta: FundMeta, today: string, assumedRate = 12): Analysis {
  const dates = instalmentDates(sip.start_date, sip.day, today);
  const months = Math.max(0, monthsBetween(sip.start_date, today));
  const base = { id: sip.id, name: sip.name, instalments: dates.length, months: Math.round(months * 10) / 10, category: meta?.scheme_category, fundName: meta?.scheme_name };
  const mk = (method: Analysis["method"], invested: number, value: number, flows: { date: string; amount: number }[], series: Point[], extra: Partial<Analysis> = {}): Analysis => {
    const x = method === "assumed" ? null : xirr([...flows, { date: today, amount: value }]);
    return { ...base, method, invested, value, gain: r2(value - invested), gainPct: invested > 0 ? r2(((value - invested) / invested) * 100) : 0, xirr: x, xirrReliable: months >= 12 && x !== null, skipped: 0, series, ...extra };
  };
  if (dates.length === 0) return mk("assumed", 0, 0, [], [], { assumedRate });

  if (navs && navs.length > 1) {
    const s = simulateNav(sip.amount, dates, navs, today);
    const counted = dates.filter((d) => d >= navs[0].date);
    const flows = counted.map((d) => ({ date: d, amount: -sip.amount }));
    // history length is measured from the first instalment that actually bought units
    const histMonths = counted.length ? Math.round(monthsBetween(counted[0], today) * 10) / 10 : 0;
    return mk("nav", s.invested, s.value, flows, s.series, { skipped: s.skipped, instalments: counted.length, months: histMonths, xirrReliable: histMonths >= 12 && flows.length > 1 });
  }
  if ((sip.current_value ?? 0) > 0) {
    const est = dates.length * sip.amount;
    const invested = (sip.invested ?? 0) > 0 ? (sip.invested as number) : est;
    const scale = est > 0 ? invested / est : 1;
    const a = simulateAssumed(sip.amount, dates, assumedRate, today); // only for the chart shape
    const series = a.series.map((p) => ({ date: p.date, invested: r2(p.invested * scale), value: p.date === today ? r2(sip.current_value as number) : r2(p.value * scale) }));
    return mk("entered", r2(invested), r2(sip.current_value as number), dates.map((d) => ({ date: d, amount: -sip.amount * scale })), series);
  }
  const a = simulateAssumed(sip.amount, dates, assumedRate, today);
  return mk("assumed", a.invested, a.value, [], a.series, { assumedRate });
}

export const FD_RATE = 7;
export const INFLATION = 6;

export function sipInsights(items: Analysis[], sips: SipRow[], ctx: { planInvest: number; efFundedPct: number }): Insight[] {
  const out: Insight[] = [];
  const total = sips.reduce((s, x) => s + x.amount, 0);

  for (const a of items) {
    if (a.instalments === 0) { out.push({ tone: "info", text: `${a.name}: no instalments have happened yet (start date is in the future).` }); continue; }
    if (a.method === "assumed") out.push({ tone: "info", text: `${a.name}: this is an estimate at an assumed ${a.assumedRate}% a year. Link the fund (search by name) to replay your SIP on its real NAV history.` });
    if (a.method === "nav" && a.months < 12) out.push({ tone: "info", text: `${a.name}: only ${Math.round(a.months)} months of history. Short-term returns swing a lot, so don't judge the fund yet.` });
    else if (a.method === "nav" && a.months < 36) out.push({ tone: "info", text: `${a.name}: under 3 years of history. Equity returns are noisy over this window; review again after 5 years.` });
    if (a.xirrReliable && a.xirr !== null) {
      const x = a.xirr * 100;
      if (x < INFLATION) out.push({ tone: "warn", text: `${a.name}: ${x.toFixed(1)}% a year is below ~${INFLATION}% inflation, so your money lost buying power over this period. Check the fund's cost and category before adding more.` });
      else if (x < FD_RATE) out.push({ tone: "warn", text: `${a.name}: ${x.toFixed(1)}% a year is below a ~${FD_RATE}% fixed deposit so far. Equity can lag for years, but compare it with your time horizon.` });
      else out.push({ tone: "good", text: `${a.name}: ${x.toFixed(1)}% a year, ahead of both inflation (~${INFLATION}%) and a ~${FD_RATE}% FD. Past returns don't guarantee future ones.` });
    }
    if (a.skipped > 0) out.push({ tone: "info", text: `${a.name}: ${a.skipped} early instalment(s) pre-date the fund's launch and were left out.` });
    const nm = `${a.fundName ?? ""} ${a.name}`;
    if (/regular/i.test(nm) && !/direct/i.test(nm)) out.push({ tone: "warn", text: `${a.name} looks like a Regular plan. Regular plans pay a distributor commission, so their yearly cost is typically higher than the Direct plan of the same fund. Over many years that adds up. Consider directing new SIPs to the Direct plan (check exit load and tax on switching first).` });
  }

  if (total > 0) {
    const flat = sipFutureValue(total, 12, 10, 0);
    const step = sipFutureValue(total, 12, 10, 10);
    out.push({ tone: "info", text: `Raising your SIPs by 10% every year would grow about ${inr(step - flat)} more over 10 years than keeping them flat (${inr(step)} vs ${inr(flat)}, assuming 12% a year. An assumption, not a promise).` });
  }
  if (ctx.planInvest > 0 && total > 0) {
    if (total < ctx.planInvest) out.push({ tone: "good", text: `Your plan allows ${inr(ctx.planInvest)}/month for investing and you put in ${inr(total)}. You could raise SIPs by up to ${inr(ctx.planInvest - total)}/month.` });
    else if (total > ctx.planInvest * 1.1) out.push({ tone: "warn", text: `You invest ${inr(total)}/month, above the ${inr(ctx.planInvest)} your plan allows. Make sure essentials and your emergency fund aren't squeezed.` });
  } else if (ctx.planInvest === 0 && total > 0) {
    out.push({ tone: "warn", text: `Your plan says to build your emergency fund first (${ctx.efFundedPct}% funded) before investing more. Keep existing SIPs if they're affordable, but avoid adding new ones until it's full.` });
  }
  const cats = items.map((a) => a.category).filter(Boolean) as string[];
  if (items.length === 1) out.push({ tone: "info", text: "You have a single SIP. Spreading across different asset types (equity, debt, gold) in line with your suggested mix reduces the damage from any one bad stretch." });
  else if (cats.length >= 2 && new Set(cats).size === 1) out.push({ tone: "info", text: `All your linked funds are in one category (${cats[0]}). Consider diversifying across categories.` });
  return out;
}
