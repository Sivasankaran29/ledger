"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowDownRight, ArrowUpRight, CalendarClock, CheckCircle2, Newspaper, Bell } from "lucide-react";
import { Card, Msg, api, inr, useApi } from "./ui";

export default function TodayCard() {
  const d = useApi<any>("/api/digest");
  const f = useApi<any>("/api/factfind");
  const [err, setErr] = useState("");
  async function mark(sip_id: number, status: "done" | "skipped") {
    setErr("");
    try { await api("/api/sip-checks", { method: "PATCH", body: { sip_id, status } }); d.reload(); } catch (e: any) { setErr(e.message); }
  }
  const comp = f.data?.completeness;
  return (
    <div className="space-y-4">
      <Card title="Today" right={<span className="text-xs text-mute">{d.data?.date}</span>}>
        {d.loading && !d.data ? <div className="space-y-3"><div className="skeleton h-5 w-2/3" /><div className="skeleton h-5 w-1/2" /><div className="skeleton h-5 w-3/4" /></div> : d.error ? <Msg error={d.error} /> : d.data && (
          <div className="space-y-5">
            <Msg error={err} />
            {d.data.sipsToday.length > 0 && (
              <section aria-label="SIPs due today">
                <h3 className="text-sm font-semibold flex items-center gap-2 mb-2"><CalendarClock size={16} className="text-brand2" />SIP day: did you do it?</h3>
                <ul className="space-y-2">{d.data.sipsToday.map((s: any) => (
                  <li key={s.sipId} className="flex flex-wrap items-center justify-between gap-2 glass !shadow-none !bg-panel2 p-3">
                    <span className="text-sm"><b>{s.name}</b> <span className="num text-mute">{inr(s.amount)}</span></span>
                    {s.status === "done" ? <span className="chip !text-brand !border-brand/40"><CheckCircle2 size={14} className="mr-1" />Done</span> : s.status === "skipped" ? <span className="chip !text-warn">Not done · <button className="underline ml-1" onClick={() => mark(s.sipId, "done")}>mark done</button></span> : (
                      <span className="flex gap-2"><button className="btn btn-primary !py-1.5" onClick={() => mark(s.sipId, "done")}>Yes, done</button><button className="btn !py-1.5" onClick={() => mark(s.sipId, "skipped")}>Not yet</button></span>
                    )}
                  </li>))}</ul>
              </section>
            )}
            {d.data.missedSips.length > 0 && <p className="text-sm text-warn">Unconfirmed in the last week: {d.data.missedSips.map((m: any) => `${m.name} (${m.date})`).join(", ")}. Check your platform.</p>}
            {d.data.market && (d.data.market.nifty || d.data.market.sensex) && (
              <section aria-label="Market"><div className="flex flex-wrap gap-3">{[d.data.market.nifty, d.data.market.sensex].filter(Boolean).map((m: any) => (
                <span key={m.name} className="glass !shadow-none !bg-panel2 px-3 py-2 text-sm flex items-center gap-2"><b>{m.name}</b><span className="num">{m.price.toFixed(0)}</span><span className={`num flex items-center ${m.changePct >= 0 ? "text-brand" : "text-bad"}`}>{m.changePct >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}{Math.abs(m.changePct)}%</span></span>))}</div></section>
            )}
            {d.data.goalsDue.length > 0 && (
              <section><h3 className="text-sm font-semibold mb-2">Coming up</h3><ul className="space-y-1 text-sm">{d.data.goalsDue.map((g: any) => <li key={g.name} className="flex justify-between"><span>{g.name} <span className="text-mute">due {g.due}</span></span><span className="num">{inr(g.amount)}</span></li>)}</ul></section>
            )}
            {d.data.alerts.length > 0 && (
              <section><h3 className="text-sm font-semibold flex items-center gap-2 mb-2"><Bell size={16} className="text-warn" />Your rules</h3><ul className="space-y-2 text-sm">{d.data.alerts.map((a: string, i: number) => <li key={i} className="text-warn">{a}</li>)}</ul></section>
            )}
            {d.data.news.length > 0 && (
              <section><h3 className="text-sm font-semibold flex items-center gap-2 mb-2"><Newspaper size={16} className="text-brand2" />News on your holdings</h3>
                <ul className="space-y-2 text-sm">{d.data.news.flatMap((n: any) => n.items.slice(0, 2).map((it: any) => <li key={it.link}><b>{n.symbol}</b> <a className="text-brand2 hover:underline" href={it.link} target="_blank" rel="noreferrer noopener">{it.title}</a> <span className="text-mute text-xs">{it.source}</span></li>))}</ul></section>
            )}
            {d.data.sipsToday.length === 0 && d.data.alerts.length === 0 && d.data.goalsDue.length === 0 && d.data.news.length === 0 && <p className="text-sm text-mute">Nothing needs your attention today.</p>}
            <div className="flex flex-wrap items-center gap-3 pt-1"><Link href="/invest#amount" className="btn btn-primary">I have money to invest</Link><span className="text-[11px] text-mute">{d.data.disclaimer}</span></div>
          </div>
        )}
      </Card>
      {comp && comp.pct < 100 && (
        <Link href="/interview" className="glass p-4 flex items-center justify-between gap-4 hover:border-brand2 transition">
          <span className="text-sm"><b>Help me advise you better.</b> <span className="text-mute">Your profile is {comp.pct}% complete. {f.data.next.length} quick question{f.data.next.length === 1 ? "" : "s"} would sharpen your plan.</span></span>
          <span className="w-24 shrink-0"><span className="bar block"><i style={{ width: `${comp.pct}%` }} /></span></span>
        </Link>
      )}
    </div>
  );
}
