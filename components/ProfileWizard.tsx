"use client";
import { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { EMPLOYMENT_TYPES, SECTORS, GOAL_OPTIONS } from "@/lib/catalog";
import { emergencyFundPlan, monthlyPlan, normalizeProfile, validateProfile, type Profile } from "@/lib/finance";
import { Field, Msg, Progress, api, inr } from "./ui";

const STEPS = ["About you", "Your work", "Income & expenses", "Assets & debts", "Protection & goals", "Your plan"];

export const EMPTY: any = {
  fullName: "", dob: "", city: "", state: "", maritalStatus: "single", dependents: 0,
  employmentType: "", profession: "", sector: "", experienceYears: 0, incomeStability: "fixed",
  monthlyIncome: "", otherIncome: 0, rent: 0, emi: 0, essentials: "", payday: 1,
  liquidSavings: 0, investments: 0, totalDebt: 0,
  healthInsurance: false, healthCover: 0, termInsurance: false, termCover: 0, riskTolerance: "medium", goals: [],
};

function stepErrors(step: number, f: any): string | null {
  const need = (c: any, m: string) => (c ? null : m);
  if (step === 0) return need(f.fullName.trim(), "Enter your full name") || need(f.dob, "Enter your date of birth") || (validateProfile({ ...normalizeProfile(f), employmentType: "student", sector: "other", profession: "x", monthlyIncome: 1 }).find((e) => /age|birth/i.test(e)) ?? null);
  if (step === 1) return need(f.employmentType, "Choose your employment type") || need(f.profession.trim(), "Enter your profession / job title") || need(f.sector, "Choose your sector");
  if (step === 2) {
    const inactive = ["student", "homemaker", "retired"].includes(f.employmentType);
    if (!inactive && !(Number(f.monthlyIncome) > 0)) return "Enter your monthly income (take-home)";
    if (f.essentials === "" || Number(f.essentials) < 0) return "Estimate your monthly essentials (groceries, utilities, transport). Enter 0 if none.";
    return null;
  }
  return null;
}

export default function ProfileWizard({ initial, onDone, submitLabel = "Finish and open my dashboard" }: { initial?: any; onDone: () => void; submitLabel?: string }) {
  const [f, setF] = useState<any>({ ...EMPTY, ...initial });
  const [step, setStep] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setF((p: any) => ({ ...p, [k]: v }));
  const num = (k: string, label: string, hint?: string) => (
    <Field label={label} hint={hint}><input className="input num" type="number" min={0} inputMode="decimal" value={f[k]} onChange={(e) => set(k, e.target.value === "" ? "" : Number(e.target.value))} /></Field>
  );

  const preview = useMemo(() => {
    const p: Profile = normalizeProfile(f);
    const ef = emergencyFundPlan(p);
    return { p, ef, plan: monthlyPlan(p, ef) };
  }, [f]);

  function next() {
    const e = stepErrors(step, f);
    if (e) { setErr(e); return; }
    setErr(""); setStep((s) => s + 1);
  }
  async function finish() {
    setBusy(true); setErr("");
    try { await api("/api/profile", { method: "PUT", body: normalizeProfile(f) }); onDone(); }
    catch (e: any) { setErr(e.message); setBusy(false); }
  }

  const sector = SECTORS.find((s) => s.id === f.sector);

  return (
    <div className="glass p-6 md:p-8 w-full max-w-3xl">
      <div className="flex items-center justify-between mb-2">
        <div className="text-xs text-mute">Step {step + 1} of {STEPS.length}</div>
        <div className="text-xs text-mute">{STEPS[step]}</div>
      </div>
      <Progress value={((step + 1) / STEPS.length) * 100} />
      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.18 }} className="mt-6 space-y-5">
          {step === 0 && (<>
            <h2 className="text-xl font-semibold">Let's get to know you</h2>
            <p className="text-sm text-mute">Your plan depends on your age, family and location. This stays private to your account.</p>
            <div className="grid md:grid-cols-2 gap-4">
              <Field label="Full name"><input className="input" value={f.fullName} onChange={(e) => set("fullName", e.target.value)} /></Field>
              <Field label="Date of birth"><input className="input" type="date" value={f.dob} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set("dob", e.target.value)} /></Field>
              <Field label="City"><input className="input" value={f.city} onChange={(e) => set("city", e.target.value)} placeholder="e.g. Bengaluru" /></Field>
              <Field label="State"><input className="input" value={f.state} onChange={(e) => set("state", e.target.value)} placeholder="e.g. Karnataka" /></Field>
              <Field label="Marital status"><select className="input" value={f.maritalStatus} onChange={(e) => set("maritalStatus", e.target.value)}>{["single", "married", "divorced", "widowed"].map((m) => <option key={m} value={m}>{m[0].toUpperCase() + m.slice(1)}</option>)}</select></Field>
              {num("dependents", "People who depend on your income", "Children, parents, spouse without income")}
            </div>
          </>)}

          {step === 1 && (<>
            <h2 className="text-xl font-semibold">Tell us about your work</h2>
            <p className="text-sm text-mute">Job security changes how big your emergency fund should be.</p>
            <div className="grid md:grid-cols-2 gap-4">
              <Field label="Employment type"><select className="input" value={f.employmentType} onChange={(e) => set("employmentType", e.target.value)}><option value="">Select…</option>{EMPLOYMENT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></Field>
              <Field label="Profession / job title"><input className="input" value={f.profession} onChange={(e) => set("profession", e.target.value)} placeholder="e.g. Software engineer, Doctor, Shop owner" /></Field>
              <Field label="Sector / industry" hint={sector ? `Job-risk level: ${sector.risk}` : undefined}><select className="input" value={f.sector} onChange={(e) => set("sector", e.target.value)}><option value="">Select…</option>{SECTORS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></Field>
              {num("experienceYears", "Years of experience")}
              <Field label="Is your income fixed or variable?"><select className="input" value={f.incomeStability} onChange={(e) => set("incomeStability", e.target.value)}><option value="fixed">Fixed monthly salary</option><option value="variable">Variable (commission, projects, seasonal)</option></select></Field>
            </div>
          </>)}

          {step === 2 && (<>
            <h2 className="text-xl font-semibold">Income and monthly costs</h2>
            <p className="text-sm text-mute">Use approximate monthly figures in ₹. Take-home (after tax) is best.</p>
            <div className="grid md:grid-cols-2 gap-4">
              {num("monthlyIncome", "Monthly take-home income", "Average over the last 6 months if variable")}
              {num("otherIncome", "Other monthly income", "Rent received, side income, interest")}
              {num("rent", "Rent / housing cost per month")}
              {num("emi", "Total EMIs per month", "Home, car, personal, education loans")}
              {num("essentials", "Other essentials per month", "Groceries, utilities, transport, school fees, medicines")}
              <Field label="Payday (day of month)"><input className="input num" type="number" min={1} max={28} value={f.payday} onChange={(e) => set("payday", Number(e.target.value))} /></Field>
            </div>
          </>)}

          {step === 3 && (<>
            <h2 className="text-xl font-semibold">What you have and owe today</h2>
            <div className="grid md:grid-cols-3 gap-4">
              {num("liquidSavings", "Cash and savings you can access now", "Bank balance, liquid funds, FDs")}
              {num("investments", "Investments", "Stocks, mutual funds, PF, gold, property excluded")}
              {num("totalDebt", "Total outstanding debt", "Loans + credit card dues")}
            </div>
          </>)}

          {step === 4 && (<>
            <h2 className="text-xl font-semibold">Protection and goals</h2>
            <div className="grid md:grid-cols-2 gap-4">
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.healthInsurance} onChange={(e) => set("healthInsurance", e.target.checked)} /> I have health insurance</label>
                {f.healthInsurance && num("healthCover", "Health cover amount (₹)")}
              </div>
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.termInsurance} onChange={(e) => set("termInsurance", e.target.checked)} /> I have term life insurance</label>
                {f.termInsurance && num("termCover", "Term cover amount (₹)")}
              </div>
              <Field label="How do you feel about investment risk?"><select className="input" value={f.riskTolerance} onChange={(e) => set("riskTolerance", e.target.value)}><option value="low">Low: protect my money</option><option value="medium">Medium: balanced</option><option value="high">High: I can handle big swings</option></select></Field>
            </div>
            <div>
              <div className="label">Your goals (pick any)</div>
              <div className="flex flex-wrap gap-2">
                {GOAL_OPTIONS.map((g) => {
                  const on = f.goals.includes(g);
                  return <button type="button" key={g} onClick={() => set("goals", on ? f.goals.filter((x: string) => x !== g) : [...f.goals, g])} className={`chip cursor-pointer ${on ? "!border-brand !text-brand bg-brand/10" : ""}`}>{g}</button>;
                })}
              </div>
            </div>
          </>)}

          {step === 5 && (<>
            <h2 className="text-xl font-semibold">Your starting plan, {f.fullName.split(" ")[0] || "there"}</h2>
            <p className="text-sm text-mute">Built from your profile. You can change any answer later in Settings.</p>
            <div className="glass p-4 !bg-panel2">
              <div className="text-xs text-mute">Recommended emergency fund</div>
              <div className="num text-3xl font-semibold text-brand">{inr(preview.ef.target)} <span className="text-base text-mute">({preview.ef.months} months)</span></div>
              <ul className="text-sm text-mute mt-3 space-y-1 list-disc pl-5">{preview.ef.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
              <div className="mt-3 text-sm">You have {inr(preview.ef.current)} ({preview.ef.fundedPct}%). Gap: <b className="num">{inr(preview.ef.gap)}</b>{preview.ef.suggestedMonthly > 0 && <> · save <b className="num">{inr(preview.ef.suggestedMonthly)}</b>/month</>}</div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
              {[["Essentials", preview.plan.needs], ["Emergency", preview.plan.emergency], ["Insurance", preview.plan.insurance], ["SIPs", preview.plan.invest]].map(([k, v]) => (
                <div key={k as string} className="glass p-3"><div className="text-xs text-mute">{k}</div><div className="num font-semibold">{inr(v as number)}</div></div>
              ))}
            </div>
            {preview.plan.warnings.map((w) => <Msg key={w} error={w} />)}
          </>)}
        </motion.div>
      </AnimatePresence>

      <div className="mt-6 space-y-3">
        <Msg error={err} />
        <div className="flex justify-between">
          <button type="button" className="btn" disabled={step === 0 || busy} onClick={() => { setErr(""); setStep(step - 1); }}>Back</button>
          {step < STEPS.length - 1 ? <button type="button" className="btn btn-primary" onClick={next}>Continue</button> : <button type="button" className="btn btn-primary" disabled={busy} onClick={finish}>{busy ? "Saving…" : submitLabel}</button>}
        </div>
      </div>
    </div>
  );
}
