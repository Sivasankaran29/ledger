"use client";
import { useMemo, useState } from "react";
import { Card, Empty, Field, Loading, Msg, api, inr, useApi } from "@/components/ui";
import { sipRequired } from "@/lib/finance";
import SipAnalysis from "@/components/SipAnalysis";
import FundPicker from "@/components/FundPicker";

export default function Sips() {
  const { data: o, loading, reload } = useApi<any>("/api/overview");
  const [c, setC] = useState({ target: 5000000, years: 15, rate: 12, step: 10, inflation: 6, existing: 0 });
  const [s, setS] = useState({ name: "", amount: "", day: "5", start_date: new Date().toISOString().slice(0, 10), scheme_code: "" });
  const [ed, setEd] = useState<any>(null);
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const calc = useMemo(() => {
    const need = sipRequired(c.target, c.rate, c.years, c.step, c.existing);
    const flat = sipRequired(c.target, c.rate, c.years, 0, c.existing);
    return { need, flat, cons: sipRequired(c.target, Math.max(1, c.rate - 3), c.years, c.step, c.existing), opt: sipRequired(c.target, c.rate + 3, c.years, c.step, c.existing) };
  }, [c]);
  if (loading && !o) return <Loading />;
  if (!o) return null;
  const n = (k: keyof typeof c) => (e: React.ChangeEvent<HTMLInputElement>) => setC({ ...c, [k]: Number(e.target.value) });
  async function add(e: React.FormEvent) {
    e.preventDefault(); setMsg({});
    try { await api("/api/crud/sips", { method: "POST", body: { ...s, amount: Number(s.amount), day: Number(s.day) } }); setS({ ...s, name: "", amount: "", scheme_code: "" }); setMsg({ ok: "SIP added" }); reload(); } catch (e: any) { setMsg({ e: e.message }); }
  }
  async function saveEdit(e: React.FormEvent) {
    e.preventDefault(); setMsg({});
    try { await api("/api/crud/sips", { method: "PATCH", body: { id: ed.id, name: ed.name, amount: Number(ed.amount), day: Number(ed.day), start_date: ed.start_date } }); setEd(null); setMsg({ ok: "SIP updated" }); reload(); } catch (er: any) { setMsg({ e: er.message }); }
  }
  const maxSip = o.plan.invest;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">SIP planner</h1>
      <Msg error={msg.e} ok={msg.ok} />
      {ed && (
        <Card title={`Edit ${ed.name}`} right={<button className="btn" onClick={() => setEd(null)}>Cancel</button>}>
          <form onSubmit={saveEdit} className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
            <div className="col-span-2"><Field label="Name"><input className="input" required value={ed.name} onChange={(e) => setEd({ ...ed, name: e.target.value })} /></Field></div>
            <Field label="Monthly amount ₹"><input className="input num" type="number" min="1" required value={ed.amount} onChange={(e) => setEd({ ...ed, amount: e.target.value })} /></Field>
            <Field label="Day of month"><input className="input num" type="number" min="1" max="28" required value={ed.day} onChange={(e) => setEd({ ...ed, day: e.target.value })} /></Field>
            <Field label="Started on"><input className="input" type="date" required value={ed.start_date} onChange={(e) => setEd({ ...ed, start_date: e.target.value })} /></Field>
            <button className="btn btn-primary col-span-2 md:col-span-3">Save changes</button>
          </form>
        </Card>
      )}
      <SipAnalysis key={o.sips.map((x: any) => `${x.id}:${x.invested}:${x.current_value}:${x.scheme_code}`).join("|")} />
      <Card title="My SIPs" right={<span className="text-xs text-mute">Total {inr(o.sipMonthly)}/month</span>}>
        {o.sips.length === 0 ? <Empty>No SIPs tracked yet.</Empty> : <div className="overflow-x-auto"><table><thead><tr><th>Name</th><th>Amount</th><th>Day</th><th>Since</th><th>Invested</th><th>Current value</th><th></th></tr></thead><tbody>{o.sips.map((x: any) => <tr key={x.id}><td>{x.name}</td><td className="num">{inr(x.amount)}</td><td>{x.day}</td><td>{x.start_date}</td><td className="num">{inr(x.invested)}</td><td className="num">{inr(x.current_value)}</td><td className="whitespace-nowrap"><button className="underline text-xs mr-3" onClick={() => { setEd({ ...x }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button><button className="underline text-xs mr-3" onClick={async () => { const inv = prompt("Total invested so far (₹)", String(x.invested)); const cv = prompt("Current value (₹)", String(x.current_value)); if (inv !== null && cv !== null) { try { await api("/api/crud/sips", { method: "PATCH", body: { id: x.id, invested: Number(inv), current_value: Number(cv) } }); reload(); } catch (e: any) { setMsg({ e: e.message }); } } }}>Update value</button><button className="btn btn-danger !py-1" aria-label={`Delete ${x.name}`} onClick={async () => { await api(`/api/crud/sips?id=${x.id}`, { method: "DELETE" }); reload(); }}>✕</button></td></tr>)}</tbody></table></div>}
        <div className="mt-5"><FundPicker onPick={(f) => setS({ ...s, name: f.name, scheme_code: f.code })} />{s.scheme_code && <div className="text-xs mb-3"><span className="chip !text-brand">Linked fund #{s.scheme_code}</span> <button type="button" className="underline text-mute ml-2" onClick={() => setS({ ...s, scheme_code: "" })}>unlink</button></div>}</div>
        <form onSubmit={add} className="grid grid-cols-2 md:grid-cols-5 gap-3 items-end">
          <Field label="Fund / SIP name"><input className="input" required value={s.name} onChange={(e) => setS({ ...s, name: e.target.value })} placeholder="Nifty 50 index fund" /></Field>
          <Field label="Monthly ₹"><input className="input num" type="number" min="1" required value={s.amount} onChange={(e) => setS({ ...s, amount: e.target.value })} /></Field>
          <Field label="Day of month"><input className="input num" type="number" min="1" max="28" value={s.day} onChange={(e) => setS({ ...s, day: e.target.value })} /></Field>
          <Field label="Started"><input className="input" type="date" required value={s.start_date} onChange={(e) => setS({ ...s, start_date: e.target.value })} /></Field>
          <button className="btn btn-primary">Add SIP</button>
        </form>
      </Card>
      <Card title="How much SIP do I need?">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <Field label="Goal amount needed at the end (₹)"><input className="input num" type="number" min="1" value={c.target} onChange={n("target")} /></Field>
          <Field label="Years"><input className="input num" type="number" min="1" max="40" value={c.years} onChange={n("years")} /></Field>
          <Field label="Expected return % / year"><input className="input num" type="number" min="1" max="30" value={c.rate} onChange={n("rate")} /></Field>
          <Field label="Yearly step-up %"><input className="input num" type="number" min="0" max="30" value={c.step} onChange={n("step")} /></Field>
          <Field label="Inflation %"><input className="input num" type="number" min="0" max="15" value={c.inflation} onChange={n("inflation")} /></Field>
          <Field label="Already invested for it (₹)"><input className="input num" type="number" min="0" value={c.existing} onChange={n("existing")} /></Field>
        </div>
        <div className="grid md:grid-cols-3 gap-3 mt-4">
          <div className="glass p-4 !bg-panel2"><div className="text-xs text-mute">Start SIP (with {c.step}% yearly step-up)</div><div className="num text-2xl font-semibold text-brand">{inr(calc.need)}<span className="text-sm text-mute">/mo</span></div></div>
          <div className="glass p-4 !bg-panel2"><div className="text-xs text-mute">Flat SIP (no step-up)</div><div className="num text-2xl font-semibold">{inr(calc.flat)}<span className="text-sm text-mute">/mo</span></div></div>
          <div className="glass p-4 !bg-panel2"><div className="text-xs text-mute">₹{c.target.toLocaleString("en-IN")} in {c.years}y feels like today</div><div className="num text-2xl font-semibold">{inr(c.target / Math.pow(1 + c.inflation / 100, c.years))}</div></div>
        </div>
        <p className="text-sm text-mute mt-3">Scenarios (starting SIP with the step-up above): conservative {c.rate - 3 < 1 ? 1 : c.rate - 3}% needs <b className="num text-ink">{inr(calc.cons)}</b>, base {c.rate}% needs <b className="num text-ink">{inr(calc.need)}</b>, optimistic {c.rate + 3}% needs <b className="num text-ink">{inr(calc.opt)}</b> per month to start.</p>
        <p className="text-sm mt-2">{maxSip > 0 ? (calc.need <= maxSip ? <span className="text-brand">This fits within the {inr(maxSip)}/month your plan allows for investing.</span> : <span className="text-warn">Your plan allows {inr(maxSip)}/month for investing. Extend the time, raise the step-up, or lower the goal.</span>) : <span className="text-warn">Your plan doesn't allow investing yet. Build your emergency fund first.</span>}</p>
        <p className="text-[11px] text-mute mt-2">Returns are assumptions, not promises. Market investments can lose value.</p>
      </Card>
    </div>
  );
}
