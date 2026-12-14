"use client";
import { useState } from "react";
import { Field, api } from "./ui";

export default function FundPicker({ onPick }: { onPick: (f: { code: string; name: string }) => void }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<{ code: string; name: string }[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function search() {
    setErr(""); setBusy(true);
    try { const r = await api(`/api/funds?q=${encodeURIComponent(q)}`); setItems(r.items); if (!r.items.length) setErr("No funds found. Try fewer words."); }
    catch (e: any) { setErr(e.message); setItems([]); } finally { setBusy(false); }
  }
  return (
    <div className="mb-4">
      <Field label="Link a mutual fund (optional, gives real returns)" hint="Search by name, e.g. “nifty 50 index direct”. Direct Plan - Growth is the usual choice for SIPs.">
        <div className="flex gap-2">
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }} placeholder="Fund name" aria-label="Search fund" />
          <button type="button" className="btn" disabled={busy || q.trim().length < 3} onClick={search}>{busy ? "…" : "Search"}</button>
        </div>
      </Field>
      {err && <div className="text-xs text-warn mt-1">{err}</div>}
      {items.length > 0 && <ul className="mt-2 max-h-48 overflow-y-auto glass !rounded-xl divide-y divide-line">{items.map((f) => <li key={f.code}><button type="button" className="w-full text-left text-sm px-3 py-2 hover:bg-panel2" onClick={() => { onPick(f); setItems([]); setQ(""); }}>{f.name}<span className="text-mute text-xs ml-2">#{f.code}</span></button></li>)}</ul>}
    </div>
  );
}
