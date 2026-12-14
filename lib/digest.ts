import { randomBytes } from "node:crypto";
import { q, run } from "./db";
import { decField, encField } from "./crypto";
import { fetchCloses } from "./market";
import { fetchNews, marketSnapshot, type NewsItem } from "./live";
import { exitStatus } from "./exits";
import { computeMetrics, emergencyFundPlan, evaluateRule, monthlyPlan, safeToSpend, type Profile, type RuleCond } from "./finance";
import { goalsBudget, planGoals } from "./goals";
import type { DigestData } from "./mail";

/** Indian Standard Time date, because SIP days and reminders are on the Indian calendar. */
export const istToday = (now = Date.now()) => new Date(now + 5.5 * 3600e3).toISOString().slice(0, 10);

export async function getFactFind(uid: number): Promise<Record<string, any>> {
  const rows = await q<{ data: string }>("SELECT data FROM fact_find WHERE user_id = ?", [uid]);
  if (!rows[0]) return {};
  try { return JSON.parse(await decField(uid, "fact_find.data", rows[0].data)) ?? {}; } catch { return {}; }
}
export async function saveFactFind(uid: number, data: Record<string, any>) {
  await run(`INSERT INTO fact_find (user_id, data, updated_at) VALUES (?,?,CURRENT_TIMESTAMP) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP`, [uid, await encField(uid, "fact_find.data", JSON.stringify(data))]);
}

export async function ensureCheck(uid: number, sipId: number, date: string): Promise<{ id: number; token: string; status: string }> {
  await run("INSERT OR IGNORE INTO sip_checks (user_id, sip_id, date, status, token) VALUES (?,?,?,?,?)", [uid, sipId, date, "asked", randomBytes(24).toString("hex")]);
  const r = await q<any>("SELECT id, token, status FROM sip_checks WHERE sip_id = ? AND date = ? AND user_id = ?", [sipId, date, uid]);
  return { id: Number(r[0].id), token: String(r[0].token), status: String(r[0].status) };
}

export type Digest = DigestData & {
  market: Awaited<ReturnType<typeof marketSnapshot>> | null;
  news: { symbol: string; items: NewsItem[] }[];
  sipsToday: { sipId: number; name: string; amount: number; status: string; token: string }[];
  exitAlerts: { symbol: string; kind: string; text: string }[];
  ruleAlerts: string[];
  holdings: { symbol: string; price: number | null; gainPct: number | null }[];
};

export async function buildDigest(uid: number, profile: Profile, appUrl: string, opts: { withNews?: boolean; today?: string } = {}): Promise<Digest> {
  const today = opts.today ?? istToday();
  const dom = Number(today.slice(8, 10));
  const [sips, holdings, watch, goals, txRows, budgetRows, ff, userRow] = await Promise.all([
    q<any>("SELECT * FROM sips WHERE user_id = ?", [uid]),
    q<any>("SELECT * FROM holdings WHERE user_id = ?", [uid]),
    q<any>("SELECT * FROM watchlist WHERE user_id = ?", [uid]),
    q<any>("SELECT * FROM goals WHERE user_id = ?", [uid]),
    q<any>("SELECT type, category, amount FROM transactions WHERE user_id = ? AND date LIKE ?", [uid, `${today.slice(0, 7)}%`]),
    Promise.resolve([] as any[]),
    getFactFind(uid),
    q<any>("SELECT name FROM users WHERE id = ?", [uid]),
  ]);
  void budgetRows;

  // SIPs due today + earlier ones still unconfirmed (last 7 days)
  const sipsToday: Digest["sipsToday"] = [];
  const dueToday = sips.filter((s: any) => Number(s.day) === dom && String(s.start_date) <= today);
  for (const s of dueToday) { const c = await ensureCheck(uid, Number(s.id), today); sipsToday.push({ sipId: Number(s.id), name: String(s.name), amount: Number(s.amount), status: c.status, token: c.token }); }
  const pending = await q<any>("SELECT c.id, c.token, c.date, s.name, s.amount FROM sip_checks c JOIN sips s ON s.id = c.sip_id WHERE c.user_id = ? AND c.status = 'asked' AND c.date < ? AND c.date >= ? ORDER BY c.date", [uid, today, new Date(new Date(today).getTime() - 7 * 864e5).toISOString().slice(0, 10)]);

  // Prices, exit rules and user watch rules (refreshes stored prices as a side effect)
  const cache = new Map<string, any>();
  const px = async (sym: string) => { if (!cache.has(sym)) cache.set(sym, await fetchCloses(sym)); return cache.get(sym); };
  const exitAlerts: Digest["exitAlerts"] = [];
  const hOut: Digest["holdings"] = [];
  for (const h of holdings) {
    const d = await px(String(h.symbol));
    if ("error" in d) { hOut.push({ symbol: h.symbol, price: null, gainPct: null }); continue; }
    const st = exitStatus({ symbol: h.symbol, qty: +h.qty, avg_price: +h.avg_price, target_price: +h.target_price || 0, stop_pct: +h.stop_pct || 0, trail_pct: +h.trail_pct || 0, buy_date: h.buy_date, peak_price: +h.peak_price || 0 }, d.price, today);
    await run("UPDATE holdings SET last_price = ?, peak_price = ? WHERE id = ? AND user_id = ?", [d.price, st.newPeak, h.id, uid]);
    hOut.push({ symbol: h.symbol, price: d.price, gainPct: st.gainPct });
    for (const a of st.alerts) exitAlerts.push({ symbol: h.symbol, kind: a.kind, text: a.text });
  }
  const ruleAlerts: string[] = [];
  const total = holdings.reduce((s: number, h: any) => s + +h.qty * (+h.last_price || +h.avg_price), 0);
  for (const w of watch) {
    const d = await px(String(w.symbol));
    if ("error" in d) continue;
    const hh = holdings.find((x: any) => String(x.symbol).toUpperCase() === String(w.symbol).toUpperCase());
    const weight = hh && total > 0 ? ((+hh.qty * d.price) / total) * 100 : 0;
    const ev = evaluateRule(JSON.parse(w.rule) as RuleCond[], computeMetrics(d.closes, weight));
    if (ev.matched) ruleAlerts.push(`Your rule${w.label ? ` "${w.label}"` : ""} on ${w.symbol} matched (price ${d.price}). Review it. This is your own rule, not a recommendation.`);
  }

  // Goals with a payment due in the next 30 days
  const ef = emergencyFundPlan(profile);
  const plan = monthlyPlan(profile, ef);
  const gp = planGoals(goals.map((g: any) => ({ id: +g.id, name: String(g.name), target: +g.target, saved: +g.saved, target_date: String(g.target_date), kind: g.kind, priority: g.priority, repeat_months: g.repeat_months })), goalsBudget(plan), today);
  const in30 = new Date(new Date(today).getTime() + 30 * 864e5).toISOString().slice(0, 10);
  const goalsDue = gp.items.filter((g) => g.status !== "done" && g.nextDue <= in30).map((g) => ({ name: g.name, amount: g.target, due: g.nextDue, monthly: g.requiredMonthly }));

  // Today's safe-to-spend
  const [y, m] = today.split("-").map(Number);
  const dim = new Date(y, m, 0).getDate();
  const wantsSpent = txRows.filter((t: any) => t.type === "expense" && !["Groceries", "Rent & Housing", "Utilities & Bills", "Transport", "Health", "Education", "EMI & Loans", "Insurance", "Investments", "Transfers"].includes(t.category)).reduce((s: number, t: any) => s + +t.amount, 0);
  const sts = safeToSpend(plan, wantsSpent, dom, dim);

  const market = await marketSnapshot().catch(() => null);
  let news: Digest["news"] = [];
  if (opts.withNews) {
    const top = [...holdings].sort((a: any, b: any) => +b.qty * (+b.last_price || +b.avg_price) - +a.qty * (+a.last_price || +a.avg_price)).slice(0, 3);
    news = (await Promise.all(top.map(async (h: any) => ({ symbol: String(h.symbol), items: await fetchNews(`${h.symbol} share NSE`, 3) })))).filter((n) => n.items.length);
  }

  const url = (t: string) => `${appUrl}/sip-confirm?t=${t}`;
  return {
    name: userRow[0]?.name || profile.fullName, date: today, appUrl,
    sips: sipsToday.filter((s) => s.status === "asked").map((s) => ({ name: s.name, amount: s.amount, confirmUrl: url(s.token) })),
    missedSips: pending.map((p: any) => ({ name: String(p.name), amount: +p.amount, date: String(p.date), confirmUrl: url(String(p.token)) })),
    goalsDue, alerts: [...exitAlerts.map((a) => a.text), ...ruleAlerts], safeToSpend: { perDay: sts.perDay, remaining: sts.remaining },
    market, news, sipsToday, exitAlerts, ruleAlerts, holdings: hOut,
  };
}
