"use client";
import { useState } from "react";
import { Card, Empty, Field, Msg, api, inr, useApi } from "@/components/ui";

export default function Pay() {
  const wallets = useApi<any>("/api/crud/wallets");
  const pays = useApi<any>("/api/payments");
  const hc = useApi<any>("/api/handcash");
  const [w, setW] = useState({ kind: "upi", handle: "", label: "", cap: "" });
  const [p, setP] = useState({ kind: "upi", payee: "", name: "", amount: "", note: "" });
  const [link, setLink] = useState<{ link: string; instructions: string } | null>(null);
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const act = async (fn: () => Promise<any>, ok?: string) => { setMsg({}); try { await fn(); if (ok) setMsg({ ok }); wallets.reload(); pays.reload(); } catch (e: any) { setMsg({ e: e.message }); } };
  const items = wallets.data?.items ?? [];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Pay & wallets</h1>
      <div className="glass p-4 text-sm text-mute">Ledger prepares the payment; <b className="text-ink">you approve it in your own app</b> (GPay, Paytm, PhonePe or HandCash). Ledger never holds money or approves anything for you. Paid UPI payments are added to your spending automatically once you confirm.</div>
      <Msg error={msg.e} ok={msg.ok} />
      <div className="grid lg:grid-cols-2 gap-4">
        <Card title="Saved wallets">
          {items.length === 0 ? <Empty>Add your UPI ID or HandCash handle.</Empty> : <ul className="space-y-2">{items.map((x: any) => <li key={x.id} className="flex justify-between items-center text-sm glass p-3 !bg-panel2"><span><b className="uppercase text-xs mr-2">{x.kind}</b>{x.kind === "handcash" ? "$" : ""}{x.handle}{x.label && <span className="text-mute"> · {x.label}</span>}{x.kind === "handcash" && x.cap > 0 && <span className="chip ml-2">cap {x.cap}/payment</span>}</span><button className="text-mute" aria-label="Remove wallet" onClick={() => act(() => api(`/api/crud/wallets?id=${x.id}`, { method: "DELETE" }))}>✕</button></li>)}</ul>}
          <form className="grid grid-cols-2 gap-3 mt-4 items-end" onSubmit={(e) => { e.preventDefault(); act(async () => { await api("/api/crud/wallets", { method: "POST", body: { ...w, cap: w.cap ? Number(w.cap) : 0 } }); setW({ ...w, handle: "", label: "", cap: "" }); }, "Wallet saved"); }}>
            <Field label="Type"><select className="input" value={w.kind} onChange={(e) => setW({ ...w, kind: e.target.value })}><option value="upi">UPI ID</option><option value="gpay">Google Pay UPI</option><option value="paytm">Paytm UPI</option><option value="handcash">HandCash</option></select></Field>
            <Field label={w.kind === "handcash" ? "HandCash handle" : "UPI ID"}><input className="input" required value={w.handle} onChange={(e) => setW({ ...w, handle: e.target.value })} placeholder={w.kind === "handcash" ? "$yourhandle" : "name@okaxis"} /></Field>
            <Field label="Label (optional)"><input className="input" value={w.label} onChange={(e) => setW({ ...w, label: e.target.value })} /></Field>
            {w.kind === "handcash" ? <Field label="Max per payment (spend cap)"><input className="input num" type="number" min="0" step="any" value={w.cap} onChange={(e) => setW({ ...w, cap: e.target.value })} /></Field> : <div />}
            <button className="btn btn-primary col-span-2">Save wallet</button>
          </form>
          {hc.data && <p className="text-[11px] text-mute mt-3">HandCash: {hc.data.message}</p>}
        </Card>
        <Card title="Make a payment">
          <form className="grid grid-cols-2 gap-3" onSubmit={(e) => { e.preventDefault(); act(async () => { const r = await api("/api/payments", { method: "POST", body: { ...p, amount: Number(p.amount) } }); setLink(r); setP({ ...p, amount: "", note: "" }); }); }}>
            <Field label="Method"><select className="input" value={p.kind} onChange={(e) => setP({ ...p, kind: e.target.value })}><option value="upi">UPI (GPay / Paytm / PhonePe)</option><option value="handcash">HandCash</option></select></Field>
            <Field label={p.kind === "upi" ? "Payee UPI ID" : "Payee $handle"}><input className="input" required value={p.payee} onChange={(e) => setP({ ...p, payee: e.target.value })} list="payees" /></Field>
            <datalist id="payees">{items.filter((x: any) => x.kind === (p.kind === "upi" ? "upi" : "handcash")).map((x: any) => <option key={x.id} value={x.handle} />)}</datalist>
            {p.kind === "upi" && <Field label="Payee name"><input className="input" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>}
            <Field label="Amount"><input className="input num" type="number" min="0.01" step="any" required value={p.amount} onChange={(e) => setP({ ...p, amount: e.target.value })} /></Field>
            <div className="col-span-2"><Field label="Note (shown to payee)"><input className="input" maxLength={50} value={p.note} onChange={(e) => setP({ ...p, note: e.target.value })} /></Field></div>
            <button className="btn btn-primary col-span-2">Prepare payment</button>
          </form>
          {link && <div className="mt-4 glass p-3 !bg-panel2 text-sm space-y-2"><div className="text-mute">{link.instructions}</div><a className="btn btn-primary w-full" href={link.link} target={link.link.startsWith("http") ? "_blank" : undefined} rel="noreferrer">Open payment app</a></div>}
        </Card>
      </div>
      <Card title="Payment history">
        {(pays.data?.items ?? []).length === 0 ? <Empty>No payments yet.</Empty> : <div className="overflow-x-auto"><table><thead><tr><th>When</th><th>Method</th><th>Payee</th><th>Amount</th><th>Status</th><th></th></tr></thead><tbody>{pays.data.items.map((x: any) => <tr key={x.id}><td className="num">{String(x.created_at).slice(0, 10)}</td><td className="uppercase text-xs">{x.kind}</td><td>{x.payee}</td><td className="num">{x.kind === "upi" ? inr(x.amount) : x.amount}</td><td><span className={`chip ${x.status === "paid" ? "!text-brand" : x.status === "pending" ? "!text-warn" : ""}`}>{x.status}</span></td><td className="whitespace-nowrap">{x.status === "pending" && <><button className="btn !py-1 mr-2" onClick={() => act(() => api("/api/payments", { method: "PATCH", body: { id: x.id, status: "paid" } }), "Marked as paid")}>Mark paid</button><button className="btn btn-danger !py-1" onClick={() => act(() => api("/api/payments", { method: "PATCH", body: { id: x.id, status: "cancelled" } }))}>Cancel</button></>}</td></tr>)}</tbody></table></div>}
      </Card>
    </div>
  );
}
