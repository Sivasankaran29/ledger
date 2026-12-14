"use client";
import { useState } from "react";
import Link from "next/link";
import { Card, Empty, Field, Loading, Msg, Progress, api, inr, useApi } from "@/components/ui";

const PRI = { 1: "High", 2: "Medium", 3: "Low" } as const;
const BADGE: Record<string, { t: string; c: string }> = { done: { t: "Done", c: "!text-brand" }, funded: { t: "On track", c: "!text-brand" }, partial: { t: "Tight", c: "!text-warn" }, unfunded: { t: "Behind", c: "!text-bad" } };

export default function Goals() {
  const { data: p, loading, reload } = useApi<any>("/api/goals-plan");
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const [f, setF] = useState({ name: "", target: "", saved: "", target_date: "", kind: "one_time", priority: "2", repeat_months: "6" });
  if (loading && !p) return <Loading />;
  if (!p) return null;
  const act = async (fn: () => Promise<any>, ok?: string) => { setMsg({}); try { await fn(); if (ok) setMsg({ ok }); reload(); } catch (e: any) { setMsg({ e: e.message }); } };
  const preset = (i: number) => { const x = p.presets[i]; if (!x) return; setF({ ...f, name: x.name, kind: x.kind, priority: String(x.priority), repeat_months: String(x.repeat_months || 6) }); };
  const add = (e: React.FormEvent) => { e.preventDefault(); act(async () => { await api("/api/crud/goals", { method: "POST", body: { name: f.name, target: Number(f.target), saved: Number(f.saved || 0), target_date: f.target_date, kind: f.kind, priority: Number(f.priority), repeat_months: f.kind === "recurring" ? Number(f.repeat_months) : 0 } }); setF({ ...f, name: "", target: "", saved: "", target_date: "" }); }, "Goal added"); };
  const R = p.raiseScenario;
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-semibold">Goals</h1><p className="text-sm text-mute">Add everything you're saving for. I'll fund the important and urgent ones first and show you what it takes to reach the rest.</p></div>
      <Msg error={msg.e} ok={msg.ok} />

      <section className="hero p-6" aria-label="Goal budget">
        <div className="text-sm opacity-90">You can put toward goals each month</div>
        <div className="num text-4xl font-bold mt-1">{inr(p.budget)}</div>
        <div className="text-sm opacity-90 mt-2">{p.items.length === 0 ? "Add a goal to see your plan." : p.feasibleAll ? `All goals fit. They need ${inr(p.totalRequired)}/month in total.` : `Your goals need ${inr(p.totalRequired)}/month. That's ${inr(p.shortfall)} more than you have, so I've ordered them by priority and deadline.`}</div>
        <div className="text-[11px] opacity-80 mt-3">Your emergency fund ({p.emergencyFundedPct}% funded), insurance and debt payments come first. 15% of the rest stays free for daily spending.</div>
      </section>

      {p.questions.length > 0 && (
        <Card title="I'd like to know">
          <ul className="space-y-2 text-sm">{p.questions.map((q: string) => <li key={q} className="flex gap-2"><span className="text-brand2">?</span>{q}</li>)}</ul>
        </Card>
      )}

      <div className="space-y-4">
        {p.items.length === 0 ? <Card><Empty>No goals yet. Add your first one below.</Empty></Card> : p.items.map((g: any, i: number) => (
          <Card key={g.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><div className="flex items-center gap-2"><span className="text-xs text-mute num">#{i + 1}</span><b className="text-base">{g.name}</b><span className="chip">{PRI[g.priority as 1 | 2 | 3]} priority</span>{g.kind === "recurring" && <span className="chip">repeats</span>}</div>
                <div className="text-xs text-mute mt-1">{g.kind === "recurring" ? `Next payment ${g.nextDue} (${inr(g.yearlyCost)} a year)` : `Target date ${g.nextDue}`} · {g.monthsLeft} months left</div></div>
              <span className={`chip ${BADGE[g.status].c}`}>{BADGE[g.status].t}</span>
            </div>
            <div className="mt-3"><Progress value={g.target > 0 ? (g.saved / g.target) * 100 : 0} tone={g.status === "unfunded" ? "bad" : g.status === "partial" ? "warn" : undefined} /></div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm mt-3">
              <div><div className="text-xs text-mute">Saved / target</div><div className="num">{inr(g.saved)} / {inr(g.target)}</div></div>
              <div><div className="text-xs text-mute">Needs per month</div><div className="num">{inr(g.requiredMonthly)}</div></div>
              <div><div className="text-xs text-mute">I'm setting aside</div><div className="num">{inr(g.allocated)}</div></div>
              <div><div className="text-xs text-mute">{g.onTime ? "On time" : "At this pace, done by"}</div><div className="num">{g.status === "done" ? "Done" : g.projectedDate ?? "Not reachable"}</div></div>
            </div>
            {g.levers.length > 0 && <div className="mt-3 glass !shadow-none !bg-panel2 p-3"><div className="text-xs font-semibold mb-1">How to get there</div><ul className="text-sm text-mute space-y-1 list-disc pl-5">{g.levers.map((l: string) => <li key={l}>{l}</li>)}</ul></div>}
            <div className="flex gap-4 text-xs mt-3 text-mute">
              <button className="underline" onClick={() => { const v = prompt("Amount saved so far (₹)", String(g.saved)); if (v !== null) act(() => api("/api/crud/goals", { method: "PATCH", body: { id: g.id, saved: Number(v) } })); }}>Update saved</button>
              <button className="underline" onClick={() => { const v = prompt("Priority: 1 = high, 2 = medium, 3 = low", String(g.priority)); if (v !== null) act(() => api("/api/crud/goals", { method: "PATCH", body: { id: g.id, priority: Number(v) } })); }}>Change priority</button>
              <button className="underline" onClick={() => { if (confirm(`Delete "${g.name}"?`)) act(() => api(`/api/crud/goals?id=${g.id}`, { method: "DELETE" })); }}>Delete</button>
            </div>
          </Card>
        ))}
      </div>

      {R && p.items.length > 0 && (
        <Card title={`If your income rises ${R.raisePct}% next January`}>
          <p className="text-sm">Putting half of the raise toward goals adds about <b className="num">{inr(R.extraPerMonth)}</b> a month from about {R.startsInMonths} months from now.{" "}
            {R.changes.length ? <>That would bring forward: {R.changes.map((c: any) => `${c.name} by ${c.monthsEarlier} month${c.monthsEarlier === 1 ? "" : "s"}`).join(", ")}.</> : "It wouldn't change the dates of your current goals."}</p>
          <p className="text-[11px] text-mute mt-2">Using the raise you told me to expect. <Link className="text-brand2 underline" href="/interview">Change it in Profile Q&A</Link>. This is a what-if, not a promise.</p>
        </Card>
      )}

      <Card title="Add a goal">
        <div className="flex flex-wrap gap-2 mb-4">{p.presets.map((x: any, i: number) => <button key={x.label} type="button" className="chip cursor-pointer hover:!text-brand2" onClick={() => preset(i)}>{x.label}</button>)}</div>
        <form onSubmit={add} className="grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
          <div className="col-span-2"><Field label="Name"><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Laptop, Sem 5 fee" /></Field></div>
          <Field label={f.kind === "recurring" ? "Amount each time ₹" : "Target ₹"}><input className="input num" type="number" min="1" required value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} /></Field>
          <Field label="Saved so far ₹"><input className="input num" type="number" min="0" value={f.saved} onChange={(e) => setF({ ...f, saved: e.target.value })} /></Field>
          <Field label={f.kind === "recurring" ? "Next due date" : "Needed by"}><input className="input" type="date" required value={f.target_date} onChange={(e) => setF({ ...f, target_date: e.target.value })} /></Field>
          <Field label="Type"><select className="input" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="one_time">One time</option><option value="recurring">Repeats (fees)</option></select></Field>
          {f.kind === "recurring" ? <Field label="Repeats every (months)"><input className="input num" type="number" min="1" max="60" value={f.repeat_months} onChange={(e) => setF({ ...f, repeat_months: e.target.value })} /></Field> : <div />}
          <Field label="Priority"><select className="input" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}><option value="1">High: must happen</option><option value="2">Medium</option><option value="3">Low: nice to have</option></select></Field>
          <button className="btn btn-primary col-span-2 md:col-span-4">Add goal</button>
        </form>
      </Card>

      <Card title="Ways to reach your goals faster">
        <ul className="space-y-2 text-sm list-disc pl-5">{p.ideas.map((i: string) => <li key={i}>{i}</li>)}</ul>
        <p className="text-[11px] text-mute mt-3">General ideas for your kind of work. Results vary, and none of these are guaranteed.</p>
      </Card>
      <p className="text-[11px] text-mute">{p.notes.join(" ")}</p>
    </div>
  );
}
