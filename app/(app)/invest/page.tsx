"use client";
import { useState } from "react";
import { Card, Empty, Field, Loading, Msg, api, inr, useApi } from "@/components/ui";

const METRICS = [["price", "Price (₹)"], ["rsi", "RSI (14)"], ["sma50", "50-day average"], ["sma200", "200-day average"], ["drop_from_high", "% below 52-week high"], ["weight", "% of my portfolio"]];

export default function Invest() {
  const { data: o, loading, reload } = useApi<any>("/api/overview");
  const w = useApi<any>("/api/watch");
  const [h, setH] = useState({ symbol: "", qty: "", avg_price: "" });
  const [r, setR] = useState({ symbol: "", label: "", metric: "rsi", op: "<", value: "30" });
  const [conds, setConds] = useState<any[]>([]);
  const [ia, setIa] = useState({ amount: "", symbol: "" });
  const [plan, setPlan] = useState<any>(null);
  const [ex, setEx] = useState<{ id: number; symbol: string; target_price: string; stop_pct: string; trail_pct: string; buy_date: string } | null>(null);
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  if (loading && !o) return <Loading />;
  if (!o) return null;
  const p = o.portfolio;
  async function run(fn: () => Promise<any>, ok: string) { setMsg({}); try { await fn(); setMsg({ ok }); reload(); w.reload(); } catch (e: any) { setMsg({ e: e.message }); } }
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Invest</h1>
      <div className="glass p-4 text-sm text-mute border-warn/30">Ledger is a tracking and alerting tool. It does <b className="text-ink">not</b> tell you what to buy or sell. Rules below are yours; a match is a prompt to research, not a recommendation. Market data is free and may be delayed.</div>
      <Msg error={msg.e} ok={msg.ok} />
      <div id="amount"><Card title="I have money to invest">
        <p className="text-sm text-mute mb-3">Tell me how much is ready (minimum ₹100). I'll check it against your emergency fund and budget and show how it could be split. Optionally enter an NSE share symbol to see how many whole shares it buys.</p>
        <form className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end" onSubmit={async (e) => { e.preventDefault(); setMsg({}); try { setPlan(await api(`/api/invest-plan?amount=${encodeURIComponent(ia.amount)}&symbol=${encodeURIComponent(ia.symbol)}`)); } catch (er: any) { setPlan(null); setMsg({ e: er.message }); } }}>
          <Field label="Amount ₹"><input className="input num" type="number" min="100" step="any" required value={ia.amount} onChange={(e) => setIa({ ...ia, amount: e.target.value })} /></Field>
          <Field label="Share symbol (optional)"><input className="input" value={ia.symbol} onChange={(e) => setIa({ ...ia, symbol: e.target.value })} placeholder="INFY" /></Field>
          <button className="btn btn-primary col-span-2">Show my options</button>
        </form>
        {plan && (<div className="mt-4 space-y-3 text-sm">
          {plan.errors?.map((n: string, i: number) => <p key={i} className="text-bad">{n}</p>)}
          {plan.notes?.map((n: string, i: number) => <p key={i} className="text-warn">{n}</p>)}
          {plan.priceNote && <p className="text-warn">{plan.priceNote}</p>}
          {plan.split && <div className="grid grid-cols-3 gap-3">{[["Shares / equity funds", plan.split.equity], ["Debt / safe", plan.split.debt], ["Gold", plan.split.gold]].map(([l, a]: any) => <div key={l} className="glass !shadow-none !bg-panel2 p-3"><div className="text-xs text-mute">{l}</div><div className="num text-lg font-semibold">{inr(a)}</div></div>)}</div>}
          {plan.stock && <div className="glass !shadow-none !bg-panel2 p-3"><b>{plan.stock.symbol}</b> at {inr(plan.stock.price)}: {plan.stock.shares > 0 ? <>{plan.stock.shares} whole share{plan.stock.shares > 1 ? "s" : ""} would cost {inr(plan.stock.cost)}, leaving {inr(plan.stock.leftover)}. It would be {plan.stock.pctOfPortfolioAfter}% of your portfolio.</> : null}{plan.stock.warning && <p className="text-warn mt-1">{plan.stock.warning}</p>}</div>}
          <p className="text-[11px] text-mute">{plan.disclaimer}</p>
        </div>)}
      </Card></div>
      <Card title="Portfolio" right={<button className="btn" onClick={() => run(async () => { const r = await api("/api/quotes", { method: "POST" }); const bad = r.results.filter((x: any) => x.error); if (bad.length) throw new Error(`Couldn't refresh: ${bad.map((b: any) => `${b.symbol} (${b.error})`).join(", ")}`); }, "Prices refreshed")}>Refresh prices</button>}>
        {p.rows.length === 0 ? <Empty>No holdings yet.</Empty> : (<>
          <div className="grid grid-cols-3 gap-3 mb-4 text-sm"><div><div className="text-xs text-mute">Value</div><div className="num text-xl font-semibold">{inr(p.total)}</div></div><div><div className="text-xs text-mute">Invested</div><div className="num text-xl font-semibold">{inr(p.invested)}</div></div><div><div className="text-xs text-mute">P&L</div><div className={`num text-xl font-semibold ${p.pnl >= 0 ? "text-brand" : "text-bad"}`}>{inr(p.pnl)} ({p.pnlPct}%)</div></div></div>
          {p.warnings.map((x: string) => <div key={x} className="text-sm text-warn mb-2">{x}</div>)}
          <div className="overflow-x-auto"><table><thead><tr><th>Symbol</th><th>Qty</th><th>Avg</th><th>Last</th><th>Value</th><th>P&L</th><th>Weight</th><th>My exit rules</th><th></th></tr></thead><tbody>{p.rows.map((x: any, i: number) => <tr key={i}><td><b>{x.symbol}</b></td><td className="num">{x.qty}</td><td className="num">{inr(x.avgPrice)}</td><td className="num">{x.lastPrice ? inr(x.lastPrice) : "n/a"}</td><td className="num">{inr(x.value)}</td><td className={`num ${x.pnl >= 0 ? "text-brand" : "text-bad"}`}>{x.pnlPct}%</td><td className="num">{x.weight}%</td><td><button className="text-xs text-brand2 underline" onClick={async () => { const row = (await api("/api/crud/holdings")).items.find((z: any) => z.symbol === x.symbol); setEx({ id: row.id, symbol: x.symbol, target_price: String(row.target_price || ""), stop_pct: String(row.stop_pct || ""), trail_pct: String(row.trail_pct || ""), buy_date: row.buy_date || "" }); }}>Set</button></td><td><button className="btn btn-danger !py-1" aria-label={`Remove ${x.symbol}`} onClick={() => run(async () => { const row = (await api("/api/crud/holdings")).items.find((z: any) => z.symbol === x.symbol); await api(`/api/crud/holdings?id=${row.id}`, { method: "DELETE" }); }, "Holding removed")}>✕</button></td></tr>)}</tbody></table></div></>)}
        <form className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5 items-end" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/api/crud/holdings", { method: "POST", body: { symbol: h.symbol, qty: Number(h.qty), avg_price: Number(h.avg_price) } }); setH({ symbol: "", qty: "", avg_price: "" }); }, "Holding added"); }}>
          <Field label="NSE symbol"><input className="input" required value={h.symbol} onChange={(e) => setH({ ...h, symbol: e.target.value })} placeholder="RELIANCE" /></Field>
          <Field label="Quantity"><input className="input num" type="number" min="0.0001" step="any" required value={h.qty} onChange={(e) => setH({ ...h, qty: e.target.value })} /></Field>
          <Field label="Average buy price ₹"><input className="input num" type="number" min="0.01" step="any" required value={h.avg_price} onChange={(e) => setH({ ...h, avg_price: e.target.value })} /></Field>
          <button className="btn btn-primary">Add holding</button>
        </form>
      </Card>
      {ex && (<Card title={`Exit rules for ${ex.symbol}`} right={<button className="btn" onClick={() => setEx(null)}>Close</button>}>
        <p className="text-sm text-mute mb-3">You decide the levels. I'll remind you in the daily summary when one is reached. These are your own rules, not recommendations. Leave a box empty to turn it off.</p>
        <form className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/api/crud/holdings", { method: "PATCH", body: { id: ex.id, target_price: Number(ex.target_price || 0), stop_pct: Number(ex.stop_pct || 0), trail_pct: Number(ex.trail_pct || 0), ...(ex.buy_date ? { buy_date: ex.buy_date } : {}) } }); setEx(null); }, "Exit rules saved"); }}>
          <Field label="Remind me at price ₹ (target)"><input className="input num" type="number" min="0" step="any" value={ex.target_price} onChange={(e) => setEx({ ...ex, target_price: e.target.value })} /></Field>
          <Field label="Remind me if down % (stop)"><input className="input num" type="number" min="0" max="90" step="any" value={ex.stop_pct} onChange={(e) => setEx({ ...ex, stop_pct: e.target.value })} /></Field>
          <Field label="Trailing: % below peak"><input className="input num" type="number" min="0" max="90" step="any" value={ex.trail_pct} onChange={(e) => setEx({ ...ex, trail_pct: e.target.value })} /></Field>
          <Field label="Buy date (for 1-year reminder)"><input className="input" type="date" value={ex.buy_date} onChange={(e) => setEx({ ...ex, buy_date: e.target.value })} /></Field>
          <button className="btn btn-primary col-span-2 md:col-span-4">Save exit rules</button>
        </form>
      </Card>)}
      <Card title="My alert rules">
        {w.loading && !w.data ? <Loading /> : (w.data?.items ?? []).length === 0 ? <Empty>No rules yet. Example: RELIANCE when RSI &lt; 30 AND % below 52-week high &gt; 20.</Empty> : (
          <div className="space-y-3">{w.data.items.map((x: any) => (
            <div key={x.id} className={`glass p-3 !bg-panel2 ${x.matched ? "!border-warn" : ""}`}>
              <div className="flex justify-between"><b>{x.symbol} <span className="text-mute font-normal">{x.label}</span></b><span className="flex items-center gap-2">{x.matched && <span className="chip !text-warn">Rule triggered. Review.</span>}<button className="text-mute" aria-label="Delete rule" onClick={() => run(() => api(`/api/watch?id=${x.id}`, { method: "DELETE" }), "Rule removed")}>✕</button></span></div>
              {x.error ? <div className="text-xs text-bad mt-1">{x.error}</div> : <><div className="text-sm num mt-1">Price {inr(x.price)}</div><ul className="text-xs text-mute mt-1">{x.detail.map((d: string) => <li key={d}>{d}</li>)}</ul></>}
            </div>))}</div>)}
        <div className="mt-5 border-t border-line pt-4 space-y-3">
          <div className="grid grid-cols-2 gap-3"><Field label="Symbol"><input className="input" value={r.symbol} onChange={(e) => setR({ ...r, symbol: e.target.value })} placeholder="TCS" /></Field><Field label="Label (optional)"><input className="input" value={r.label} onChange={(e) => setR({ ...r, label: e.target.value })} /></Field></div>
          <div className="flex gap-2 flex-wrap items-end">
            <select className="input !w-48" value={r.metric} onChange={(e) => setR({ ...r, metric: e.target.value })} aria-label="Metric">{METRICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <select className="input !w-20" value={r.op} onChange={(e) => setR({ ...r, op: e.target.value })} aria-label="Operator"><option>&lt;</option><option>&gt;</option></select>
            <input className="input num !w-28" type="number" step="any" value={r.value} onChange={(e) => setR({ ...r, value: e.target.value })} aria-label="Value" />
            <button className="btn" onClick={() => setConds([...conds, { metric: r.metric, op: r.op, value: Number(r.value) }])}>+ Add condition</button>
          </div>
          {conds.length > 0 && <div className="flex gap-2 flex-wrap">{conds.map((c, i) => <span key={i} className="chip">{c.metric} {c.op} {c.value} <button className="ml-2" aria-label="Remove condition" onClick={() => setConds(conds.filter((_, j) => j !== i))}>✕</button></span>)}</div>}
          <button className="btn btn-primary" onClick={() => run(async () => { await api("/api/watch", { method: "POST", body: { symbol: r.symbol, label: r.label, conds } }); setConds([]); setR({ ...r, symbol: "", label: "" }); }, "Rule saved")}>Save rule (all conditions must match)</button>
        </div>
      </Card>
    </div>
  );
}
