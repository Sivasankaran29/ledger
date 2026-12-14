"use client";
import { useRef, useState, useEffect } from "react";
import { Card, api } from "@/components/ui";

type M = { role: "user" | "assistant"; content: string; source?: string };
const SUGGEST = ["Can I afford a ₹40,000 phone this month?", "How is my emergency fund doing?", "Where did my money go this month?", "How should I split my savings?"];

export default function Advisor() {
  const [msgs, setMsgs] = useState<M[]>([{ role: "assistant", content: "Hi! Ask me about your spending, budget, savings or whether you can afford something. I use your real numbers. I can't recommend specific stocks or funds." }]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);
  async function send(text: string) {
    if (!text.trim() || busy) return;
    const history = msgs.slice(1).map(({ role, content }) => ({ role, content }));
    setMsgs((m) => [...m, { role: "user", content: text }]); setQ(""); setBusy(true);
    try { const r = await api("/api/advisor", { method: "POST", body: { question: text, history } }); setMsgs((m) => [...m, { role: "assistant", content: r.answer, source: r.source }]); }
    catch (e: any) { setMsgs((m) => [...m, { role: "assistant", content: `Sorry: ${e.message}` }]); } finally { setBusy(false); }
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Advisor</h1>
      <Card>
        <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1" aria-live="polite">
          {msgs.map((m, i) => (<div key={i} className={`flex ${m.role === "user" ? "justify-end" : ""}`}><div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap ${m.role === "user" ? "bg-brand/15 border border-brand/30" : "bg-panel2 border border-line"}`}>{m.content}{m.source && <div className="text-[10px] text-mute mt-1">via {m.source}</div>}</div></div>))}
          {busy && <div className="text-mute text-sm animate-pulse">Thinking…</div>}
          <div ref={end} />
        </div>
        <div className="flex flex-wrap gap-2 mt-4">{SUGGEST.map((s) => <button key={s} className="chip cursor-pointer hover:text-ink" onClick={() => send(s)}>{s}</button>)}</div>
        <form className="flex gap-2 mt-3" onSubmit={(e) => { e.preventDefault(); send(q); }}>
          <input className="input" placeholder="Ask about your money…" value={q} onChange={(e) => setQ(e.target.value)} maxLength={600} aria-label="Your question" />
          <button className="btn btn-primary" disabled={busy || !q.trim()}>Send</button>
        </form>
        <p className="text-[11px] text-mute mt-2">Identifiers are masked before any text reaches an external AI. Not investment advice.</p>
      </Card>
    </div>
  );
}
