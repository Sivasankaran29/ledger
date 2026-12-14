"use client";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Card, Loading, Msg, Progress, api, useApi } from "@/components/ui";

export default function Interview() {
  const { data: d, loading, reload } = useApi<any>("/api/factfind");
  const [val, setVal] = useState("");
  const [skip, setSkip] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const [edit, setEdit] = useState<string | null>(null);
  if (loading && !d) return <Loading />;
  if (!d) return null;
  const q = edit ? d.questions.find((x: any) => x.id === edit) : d.next.filter((n: any) => !skip.includes(n.id))[0];
  async function answer(id: string, value: any) {
    setErr("");
    try { await api("/api/factfind", { method: "PUT", body: { id, value } }); setVal(""); setEdit(null); reload(); } catch (e: any) { setErr(e.message); }
  }
  const show = (qn: any) => { const a = d.answers[qn.id]; if (qn.type === "bool") return a ? "Yes" : "No"; if (qn.type === "choice") return qn.options.find((o: any) => o.value === a)?.label ?? String(a); return `${qn.unit === "₹" ? "₹" : ""}${Number(a).toLocaleString("en-IN")}${qn.unit === "%" ? "%" : ""}`; };
  return (
    <div className="space-y-6 max-w-3xl">
      <div><h1 className="text-2xl font-semibold">Profile Q&A</h1><p className="text-sm text-mute">A good adviser asks before advising. Answer what you're comfortable with. Each answer makes your plan more accurate, and I'll always tell you why I'm asking.</p></div>
      <Card>
        <div className="flex items-center justify-between text-sm mb-2"><span><b className="num">{d.completeness.pct}%</b> of what I'd like to know</span><span className="text-mute">{d.completeness.answered} of {d.completeness.total} answered</span></div>
        <Progress value={d.completeness.pct} />
      </Card>
      <Msg error={err} />
      {q ? (
        <Card title={q.section}>
          <h2 className="text-lg font-semibold">{q.ask}</h2>
          <p className="text-sm text-mute mt-1">Why I'm asking: {q.why}</p>
          <div className="mt-4">
            {q.type === "choice" && <div className="grid gap-2">{q.options.map((o: any) => <button key={o.value} className="btn !justify-start" onClick={() => answer(q.id, o.value)}>{o.label}</button>)}</div>}
            {q.type === "bool" && <div className="flex gap-3"><button className="btn btn-primary" onClick={() => answer(q.id, true)}>Yes</button><button className="btn" onClick={() => answer(q.id, false)}>No</button></div>}
            {q.type === "number" && <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); answer(q.id, val); }}><input className="input num" type="number" min={q.min ?? 0} max={q.max} step="any" required autoFocus value={val} onChange={(e) => setVal(e.target.value)} aria-label={q.ask} placeholder={q.unit === "%" ? "e.g. 10" : "e.g. 0"} /><button className="btn btn-primary">Save</button></form>}
          </div>
          {!edit && <button className="text-xs text-mute underline mt-4" onClick={() => setSkip([...skip, q.id])}>Skip for now</button>}
          {edit && <button className="text-xs text-mute underline mt-4" onClick={() => setEdit(null)}>Cancel</button>}
        </Card>
      ) : (
        <Card><div className="flex items-center gap-3"><CheckCircle2 className="text-brand" /><div><b>{d.next.length ? "You skipped a few. Come back anytime." : "That's everything I need for now."}</b><p className="text-sm text-mute">Your advice below is based on what you've told me.</p></div></div></Card>
      )}

      {d.risk && <Card title="Your risk comfort"><p className="text-sm">From your answers, you look like a <b>{d.risk.level}</b>-risk investor. It shapes the stock, debt and gold mix I suggest.</p></Card>}

      {d.advice.length > 0 && (
        <Card title="What this means for you">
          <ul className="space-y-3">{d.advice.map((a: any, i: number) => <li key={i} className={`text-sm flex gap-3 ${a.tone === "warn" ? "text-warn" : a.tone === "good" ? "text-brand" : "text-ink"}`}><i className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${a.tone === "warn" ? "bg-warn" : a.tone === "good" ? "bg-brand" : "bg-mute"}`} /><span>{a.text}</span></li>)}</ul>
          <p className="text-[11px] text-mute mt-3">General guidance from rules of thumb. Not personal investment advice.</p>
        </Card>
      )}

      {Object.keys(d.answers).length > 0 && (
        <Card title="Your answers">
          <ul className="divide-y divide-line">{d.questions.filter((x: any) => d.answers[x.id] !== undefined).map((x: any) => (
            <li key={x.id} className="py-2.5 flex items-start justify-between gap-4 text-sm"><span className="text-mute">{x.ask}</span><span className="shrink-0 text-right"><b>{show(x)}</b> <button className="text-brand2 underline ml-2 text-xs" onClick={() => { setEdit(x.id); setVal(""); }}>Change</button></span></li>))}</ul>
        </Card>
      )}
    </div>
  );
}
