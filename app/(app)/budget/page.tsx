"use client";
import { useState } from "react";
import { CATEGORIES, SKIP_CATS } from "@/lib/catalog";
import QuickProfileEdit from "@/components/QuickProfileEdit";
import { Card, Empty, Loading, Msg, Progress, api, inr, useApi } from "@/components/ui";

export default function Budget() {
  const { data: o, loading, reload } = useApi<any>("/api/overview");
  const [cat, setCat] = useState<string>(CATEGORIES[0]);
  const [lim, setLim] = useState("");
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  if (loading && !o) return <Loading />;
  if (!o) return null;
  async function save(items: any[]) { setMsg({}); try { await api("/api/budgets", { method: "PUT", body: { items } }); setMsg({ ok: "Budget saved" }); reload(); } catch (e: any) { setMsg({ e: e.message }); } }
  const p = o.plan;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Monthly budget</h1>
      <Msg error={msg.e} ok={msg.ok} />
      <QuickProfileEdit onSaved={reload} />
      <Card title="Your plan this month">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
          {[["Income", p.income], ["Essentials (fixed)", p.needs], ["Emergency fund", p.emergency], ["Insurance", p.insurance], ["SIPs / invest", p.invest], ["Wants (spend freely)", p.wants]].map(([k, v]) => <div key={k as string} className="glass p-3"><div className="text-xs text-mute">{k}</div><div className="num text-lg font-semibold">{inr(v as number)}</div></div>)}
        </div>
        <p className="text-sm text-mute mt-3">Savings rate: <b className="text-ink">{p.savingsRate}%</b> · Safe to spend: <b className="text-ink num">{inr(o.safeToSpend.remaining)}</b> ({inr(o.safeToSpend.perDay)}/day)</p>
      </Card>
      <Card title="Category limits" right={o.budgetSuggestions.length > 0 && <button className="btn" onClick={() => save(o.budgetSuggestions.slice(0, 10))}>Use suggestions from my history</button>}>
        {o.budgets.length === 0 ? <Empty>No limits yet. Set one below{o.budgetSuggestions.length ? " or use suggestions from your history" : ""}.</Empty> : (
          <div className="space-y-4">{o.budgets.map((b: any) => (
            <div key={b.category}>
              <div className="flex justify-between text-sm"><span>{b.category}</span><span className="num">{inr(b.spent)} / {inr(b.limit)} <button className="text-mute ml-2" aria-label={`Remove ${b.category} limit`} onClick={() => save([{ category: b.category, limit: 0 }])}>✕</button></span></div>
              <Progress value={b.pct * 100} tone={b.status === "over" ? "bad" : b.status === "at-risk" ? "warn" : undefined} />
              {b.status !== "ok" && <div className={`text-xs mt-1 ${b.status === "over" ? "text-bad" : "text-warn"}`}>{b.status === "over" ? "Over budget" : `On pace for ${inr(b.projected)}`}</div>}
            </div>))}
          </div>)}
        <form className="flex gap-2 mt-5" onSubmit={(e) => { e.preventDefault(); save([{ category: cat, limit: Number(lim) }]); setLim(""); }}>
          <select className="input" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">{CATEGORIES.filter((c) => !SKIP_CATS.has(c)).map((c) => <option key={c}>{c}</option>)}</select>
          <input className="input num !w-40" type="number" min="1" required placeholder="Monthly limit" value={lim} onChange={(e) => setLim(e.target.value)} aria-label="Limit" />
          <button className="btn btn-primary">Set</button>
        </form>
      </Card>
    </div>
  );
}
