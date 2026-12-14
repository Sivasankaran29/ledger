"use client";
import { useState } from "react";
import { CATEGORIES } from "@/lib/catalog";
import { Card, Empty, Field, Loading, Msg, api, inr, monthNow, useApi } from "@/components/ui";

export default function Transactions() {
  const [month, setMonth] = useState(monthNow());
  const [qs, setQs] = useState("");
  const [cat, setCat] = useState("");
  const url = `/api/transactions?month=${month}${qs ? `&q=${encodeURIComponent(qs)}` : ""}${cat ? `&category=${encodeURIComponent(cat)}` : ""}`;
  const { data, loading, reload } = useApi<any>(url);
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const [form, setForm] = useState({ date: new Date().toISOString().slice(0, 10), merchant: "", amount: "", type: "expense", category: "" });
  const [imp, setImp] = useState({ kind: "csv", text: "" });
  const [busy, setBusy] = useState(false);
  const [ed, setEd] = useState<any>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault(); setMsg({});
    try { const r = await api("/api/transactions", { method: "POST", body: { ...form, amount: Number(form.amount), category: form.category || undefined } }); setMsg({ ok: `Added under ${r.category}` }); setForm({ ...form, merchant: "", amount: "" }); reload(); }
    catch (e: any) { setMsg({ e: e.message }); }
  }
  async function doImport() {
    setMsg({}); setBusy(true);
    try { const r = await api("/api/import", { method: "POST", body: imp }); setMsg({ ok: `Imported ${r.added} new, ${r.duplicates} duplicates skipped, ${r.skipped} unreadable rows.` }); setImp({ ...imp, text: "" }); reload(); }
    catch (e: any) { setMsg({ e: e.message }); } finally { setBusy(false); }
  }
  async function saveEdit(e: React.FormEvent) {
    e.preventDefault(); setMsg({});
    try { await api("/api/transactions", { method: "PATCH", body: { id: ed.id, date: ed.date, merchant: ed.merchant, amount: Number(ed.amount), type: ed.type, category: ed.category, note: ed.note ?? "" } }); setEd(null); setMsg({ ok: "Transaction updated" }); reload(); }
    catch (er: any) { setMsg({ e: er.message }); }
  }
  async function onFile(f?: File) { if (!f) return; setImp({ kind: "csv", text: await f.text() }); }

  const items = data?.items ?? [];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Spending</h1>
      <Msg error={msg.e} ok={msg.ok} />
      {ed && (
        <Card title="Edit transaction" right={<button className="btn" onClick={() => setEd(null)}>Cancel</button>}>
          <form onSubmit={saveEdit} className="grid grid-cols-2 md:grid-cols-3 gap-3 items-end">
            <Field label="Date"><input className="input" type="date" required value={ed.date} onChange={(e) => setEd({ ...ed, date: e.target.value })} /></Field>
            <Field label="Amount (₹)"><input className="input num" type="number" min="0.01" step="0.01" required value={ed.amount} onChange={(e) => setEd({ ...ed, amount: e.target.value })} /></Field>
            <Field label="Type"><select className="input" value={ed.type} onChange={(e) => setEd({ ...ed, type: e.target.value })}><option value="expense">Expense</option><option value="income">Income</option></select></Field>
            <div className="col-span-2"><Field label="Description"><input className="input" required value={ed.merchant} onChange={(e) => setEd({ ...ed, merchant: e.target.value })} /></Field></div>
            <Field label="Category"><select className="input" value={ed.category} onChange={(e) => setEd({ ...ed, category: e.target.value })}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
            <div className="col-span-2 md:col-span-3"><Field label="Note (optional)"><input className="input" value={ed.note ?? ""} onChange={(e) => setEd({ ...ed, note: e.target.value })} /></Field></div>
            <button className="btn btn-primary col-span-2 md:col-span-3">Save changes</button>
          </form>
        </Card>
      )}
      <Card title="Transactions">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-4">
          <input className="input" type="month" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month" />
          <select className="input" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category filter"><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
          <input className="input col-span-2 md:col-span-1" placeholder="Search…" value={qs} onChange={(e) => setQs(e.target.value)} aria-label="Search transactions" />
        </div>
        {loading && !data ? <Loading /> : items.length === 0 ? <Empty>No transactions for this view.</Empty> : (
          <ul className="divide-y divide-line">
            {items.map((t: any) => (
              <li key={t.id} className="py-3 flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
                <div className="flex items-start justify-between gap-3 md:flex-1 min-w-0">
                  <div className="min-w-0"><div className="font-medium text-sm truncate">{t.merchant}</div><div className="text-[11px] text-mute num">{t.date} · {t.method}</div></div>
                  <div className={`num font-semibold text-sm shrink-0 md:hidden ${t.type === "income" ? "text-brand" : ""}`}>{t.type === "income" ? "+" : "−"}{inr(t.amount)}</div>
                </div>
                <select className="input !py-1.5 md:!w-44" value={t.category} onChange={async (e) => { await api("/api/transactions", { method: "PATCH", body: { id: t.id, category: e.target.value } }); reload(); }} aria-label={`Category for ${t.merchant}`}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
                <div className={`num font-semibold text-sm w-28 text-right hidden md:block ${t.type === "income" ? "text-brand" : ""}`}>{t.type === "income" ? "+" : "−"}{inr(t.amount)}</div>
                <div className="flex gap-2 shrink-0"><button className="btn !py-1.5 flex-1" aria-label={`Edit ${t.merchant}`} onClick={() => { setEd({ ...t }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button><button className="btn btn-danger !py-1.5" aria-label={`Delete ${t.merchant}`} onClick={async () => { if (!confirm(`Delete "${t.merchant}" (${inr(t.amount)})?`)) return; await api(`/api/transactions?id=${t.id}`, { method: "DELETE" }); reload(); }}>Delete</button></div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <div className="grid lg:grid-cols-2 gap-4">
        <Card title="Import statement or SMS">
          <div className="flex gap-2 mb-3">
            {["csv", "sms"].map((k) => <button key={k} className={`btn ${imp.kind === k ? "btn-primary" : ""}`} onClick={() => setImp({ ...imp, kind: k })}>{k === "csv" ? "Bank statement (CSV)" : "Bank SMS"}</button>)}
          </div>
          {imp.kind === "csv" && <input type="file" accept=".csv,text/csv" className="text-sm mb-3 block" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Statement CSV file" />}
          <textarea className="input h-32 font-mono text-xs" placeholder={imp.kind === "csv" ? "Date,Narration,Debit,Credit\n01/12/2026,UPI-SWIGGY,450,," : "Rs.450.00 debited from A/c XX1234 to VPA swiggy@icici on 01-12-26"} value={imp.text} onChange={(e) => setImp({ ...imp, text: e.target.value })} aria-label="Paste data" />
          <button className="btn btn-primary mt-3" disabled={busy || !imp.text.trim()} onClick={doImport}>{busy ? "Importing…" : "Import"}</button>
          <p className="text-[11px] text-mute mt-2">Duplicates are skipped automatically. Download a CSV from your bank or from Paytm/GPay statements. Data stays in your account.</p>
        </Card>
        <Card title="Add manually">
          <form onSubmit={add} className="grid grid-cols-2 gap-3">
            <Field label="Date"><input className="input" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></Field>
            <Field label="Amount (₹)"><input className="input num" type="number" min="0" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
            <Field label="Merchant / description"><input className="input" required value={form.merchant} onChange={(e) => setForm({ ...form, merchant: e.target.value })} /></Field>
            <Field label="Type"><select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}><option value="expense">Expense</option><option value="income">Income</option></select></Field>
            <div className="col-span-2"><Field label="Category" hint="Leave on Auto and we'll categorise it"><select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option value="">Auto</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field></div>
            <button className="btn btn-primary col-span-2">Add transaction</button>
          </form>
        </Card>
      </div>
    </div>
  );
}
