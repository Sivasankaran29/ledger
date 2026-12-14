"use client";
import Link from "next/link";
import { useState } from "react";
import { Card, Empty, Field, Loading, Msg, Progress, api, inr, useApi } from "@/components/ui";
import { goalPlan } from "@/lib/finance";

export default function Savings() {
  const { data: o, loading, reload } = useApi<any>("/api/overview");
  const [g, setG] = useState({ name: "", target: "", saved: "", target_date: "" });
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const [months, setMonths] = useState(12);
  if (loading && !o) return <Loading />;
  if (!o) return null;
  const ef = o.emergency;
  async function addGoal(e: React.FormEvent) {
    e.preventDefault(); setMsg({});
    try { await api("/api/crud/goals", { method: "POST", body: { ...g, target: Number(g.target), saved: Number(g.saved || 0) } }); setG({ name: "", target: "", saved: "", target_date: "" }); setMsg({ ok: "Goal added" }); reload(); } catch (e: any) { setMsg({ e: e.message }); }
  }
  const tl = ef.timelines.find((t: any) => t.months === months) ?? ef.timelines[1];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Savings & protection</h1>
      <Msg error={msg.e} ok={msg.ok} />
      <Card title="Your emergency fund plan">
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <div className="text-xs text-mute">Target for a {o.profile.profession} in {o.profile.sector.replace("_", " ")}</div>
            <div className="num text-3xl font-semibold text-brand">{inr(ef.target)}</div>
            <div className="text-sm text-mute">{ef.months} months × {inr(ef.essentialMonthly)} essentials</div>
            <div className="mt-3"><Progress value={ef.fundedPct} tone={ef.fundedPct < 34 ? "bad" : ef.fundedPct < 100 ? "warn" : undefined} /></div>
            <div className="text-sm mt-2">{inr(ef.current)} saved · gap <b className="num">{inr(ef.gap)}</b></div>
            <h3 className="text-xs uppercase text-mute mt-5 mb-2">Why {ef.months} months</h3>
            <ul className="text-sm text-mute list-disc pl-5 space-y-1">{ef.reasons.map((r: string) => <li key={r}>{r}</li>)}</ul>
          </div>
          <div>
            <h3 className="text-xs uppercase text-mute mb-2">Where to keep it</h3>
            <div className="space-y-2">{ef.tiers.map((t: any) => <div key={t.name} className="glass p-3 !bg-panel2"><div className="flex justify-between text-sm"><b>{t.name}</b><span className="num">{inr(t.amount)}</span></div><div className="text-xs text-mute">{t.where}</div></div>)}</div>
            {ef.gap > 0 && (<div className="mt-4"><div className="label">Fill the gap in</div>
              <div className="flex gap-2 mb-2">{ef.timelines.map((t: any) => <button key={t.months} className={`btn !py-1 ${months === t.months ? "btn-primary" : ""}`} onClick={() => setMonths(t.months)}>{t.months} mo</button>)}</div>
              <div className="text-sm">Save <b className="num text-brand">{inr(tl.monthly)}</b> per month. Recommended pace: {inr(ef.suggestedMonthly)}/month.</div></div>)}
          </div>
        </div>
      </Card>

      <Card title="Insurance check (rule of thumb)">
        <div className="grid md:grid-cols-2 gap-4">{o.insurance.map((i: any) => (
          <div key={i.kind} className="glass p-4 !bg-panel2"><div className="flex justify-between"><b>{i.kind}</b><span className={`chip ${i.gap > 0 ? "!text-warn" : "!text-brand"}`}>{i.gap > 0 ? "Gap" : "Covered"}</span></div>
            <div className="text-sm mt-2 text-mute">Recommended {inr(i.recommended)} · you have {inr(i.current)}</div>{i.gap > 0 && <div className="text-sm num text-warn">Shortfall {inr(i.gap)}</div>}<div className="text-xs text-mute mt-1">{i.note}</div></div>))}</div>
      </Card>

      <Card title="Suggested asset mix (rule of thumb)">
        <div className="flex gap-4 text-sm"><span>Equity <b className="num">{o.allocation.equity}%</b></span><span>Debt <b className="num">{o.allocation.debt}%</b></span><span>Gold <b className="num">{o.allocation.gold}%</b></span></div>
        <p className="text-xs text-mute mt-2">Based on age {o.allocation.age} and your {o.profile.riskTolerance} risk comfort ("100 − age" rule). Educational, not personalised advice.</p>
      </Card>

      <Link href="/goals" className="glass p-4 flex items-center justify-between hover:border-brand2 transition"><span className="text-sm"><b>Your goals now have their own planner.</b> <span className="text-mute">Priorities, fees that repeat, and what it takes to reach each one.</span></span><span className="text-brand2 text-sm font-medium">Open Goals →</span></Link>
    </div>
  );
}
