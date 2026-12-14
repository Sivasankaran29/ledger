import { guarded, json } from "@/lib/api";
import { q } from "@/lib/db";
import { getFund } from "@/lib/navs";
import { analyzeSip, sipInsights, type SipRow } from "@/lib/sip";
import { emergencyFundPlan, monthlyPlan } from "@/lib/finance";

export const maxDuration = 30;

export const GET = guarded(async (_req, { uid, profile }) => {
  const rows = await q<any>("SELECT * FROM sips WHERE user_id = ? ORDER BY id", [uid]);
  const sips: SipRow[] = rows.map((r) => ({ id: Number(r.id), name: String(r.name), amount: Number(r.amount), day: Number(r.day) || 5, start_date: String(r.start_date), invested: Number(r.invested) || 0, current_value: Number(r.current_value) || 0, scheme_code: r.scheme_code ? String(r.scheme_code) : null }));
  const today = new Date().toISOString().slice(0, 10);
  const codes = [...new Set(sips.map((s) => s.scheme_code).filter(Boolean) as string[])];
  const funds = new Map(await Promise.all(codes.map(async (c) => [c, await getFund(c)] as const)));
  const unavailable: string[] = [];
  const items = sips.map((s) => {
    const f = s.scheme_code ? funds.get(s.scheme_code) : null;
    if (s.scheme_code && !f) unavailable.push(s.name);
    return analyzeSip(s, f?.navs ?? null, f?.meta ?? null, today);
  });
  const ef = emergencyFundPlan(profile);
  const plan = monthlyPlan(profile, ef);
  const invested = items.reduce((a, x) => a + x.invested, 0);
  const value = items.reduce((a, x) => a + x.value, 0);
  return json({
    asOf: today, items, unavailable,
    totals: { invested: Math.round(invested), value: Math.round(value), gain: Math.round(value - invested), gainPct: invested > 0 ? Math.round(((value - invested) / invested) * 10000) / 100 : 0 },
    insights: sipInsights(items, sips, { planInvest: plan.invest, efFundedPct: ef.fundedPct }),
    disclaimer: "Past performance does not guarantee future returns. NAV data: AMFI via mfapi.in (free, may lag a day). Estimates ignore exit loads, taxes and missed instalments.",
  });
});
