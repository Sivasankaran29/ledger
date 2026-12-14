"use client";
import { useEffect, useState } from "react";
import { Card, Field, Msg, api, inr } from "./ui";

const NUM = ["monthlyIncome", "otherIncome", "rent", "emi", "essentials", "liquidSavings", "investments", "totalDebt", "payday"] as const;
type K = (typeof NUM)[number];

/** Edit the numbers that drive every plan without walking through the whole onboarding again. */
export default function QuickProfileEdit({ onSaved, defaultOpen = false }: { onSaved?: () => void; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [p, setP] = useState<any>(null);
  const [f, setF] = useState<Record<string, string>>({});
  const [stab, setStab] = useState("fixed");
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || p) return;
    api("/api/profile").then((r) => { setP(r.profile); setStab(r.profile.incomeStability); setF(Object.fromEntries(NUM.map((k) => [k, String(r.profile[k] ?? 0)]))); }).catch((e) => setMsg({ e: e.message }));
  }, [open, p]);

  const set = (k: K) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const field = (k: K, label: string, hint?: string, max?: number) => (
    <Field label={label} hint={hint}><input className="input num" type="number" inputMode="decimal" min="0" max={max} step="any" value={f[k] ?? ""} onChange={set(k)} /></Field>
  );
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg({}); setBusy(true);
    try {
      const next = { ...p, incomeStability: stab, ...Object.fromEntries(NUM.map((k) => [k, Number(f[k] || 0)])) };
      const r = await api("/api/profile", { method: "PUT", body: next });
      setP(next);
      setMsg({ ok: `Saved. Your plan now has ${inr(r.plan.wants)} for everyday spending and ${inr(r.plan.emergency + r.plan.invest + r.plan.insurance)} going to savings and protection each month.` });
      onSaved?.();
    } catch (er: any) { setMsg({ e: er.message }); } finally { setBusy(false); }
  }
  return (
    <Card title="Your monthly numbers" right={<button className="btn" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Close" : "Edit income & expenses"}</button>}>
      {!open ? <p className="text-sm text-mute">Changed jobs, got a raise, or rent went up? Update your income and essentials here and every plan, budget and goal recalculates.</p> : !p ? <div className="skeleton h-40" /> : (
        <form onSubmit={save} className="space-y-4">
          <Msg error={msg.e} ok={msg.ok} />
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {field("monthlyIncome", "Monthly take-home income ₹", "After tax. Average of 6 months if it varies")}
            {field("otherIncome", "Other monthly income ₹", "Side work, rent received, stipend")}
            <Field label="Is your income steady?"><select className="input" value={stab} onChange={(e) => setStab(e.target.value)}><option value="fixed">Steady, same every month</option><option value="variable">Varies month to month</option></select></Field>
            {field("rent", "Rent / housing ₹")}
            {field("emi", "Loan EMIs ₹ per month")}
            {field("essentials", "Other essentials ₹", "Groceries, utilities, transport, fees, medicines")}
            {field("payday", "Payday (day of month)", "1 to 28", 28)}
            {field("liquidSavings", "Cash & savings ₹", "Counts toward your emergency fund")}
            {field("investments", "Investments ₹", "Funds, stocks, FDs")}
            {field("totalDebt", "Total debt ₹", "Loans and card dues")}
          </div>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : "Save and recalculate"}</button>
        </form>
      )}
      {!open && msg.ok && <div className="mt-3"><Msg ok={msg.ok} /></div>}
    </Card>
  );
}
