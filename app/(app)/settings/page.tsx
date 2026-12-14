"use client";
import { useState } from "react";
import ProfileWizard from "@/components/ProfileWizard";
import { Card, Loading, Msg, api, useApi } from "@/components/ui";
import QuickProfileEdit from "@/components/QuickProfileEdit";
import ThemeToggle from "@/components/ThemeToggle";
import { ShieldCheck } from "lucide-react";

export default function Settings() {
  const { data, loading } = useApi<any>("/api/profile");
  const ff = useApi<any>("/api/factfind");
  const sec = useApi<any>("/api/security");
  const [edit, setEdit] = useState(false);
  const [msg, setMsg] = useState<{ e?: string; ok?: string }>({});
  if (loading) return <Loading />;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <Msg error={msg.e} ok={msg.ok} />
      <Card title="Your profile" right={<button className="btn" onClick={() => setEdit(!edit)}>{edit ? "Close" : "Edit answers"}</button>}>
        {edit ? <ProfileWizard initial={data?.profile} submitLabel="Save changes" onDone={() => { setEdit(false); setMsg({ ok: "Profile updated. Your plans have been recalculated." }); }} /> : (
          <p className="text-sm text-mute">{data?.profile?.fullName} · {data?.profile?.profession}. Update your income, expenses, savings or goals any time and every plan recalculates.</p>)}
      </Card>
      <QuickProfileEdit />
      <Card title="Email reminders">
        <p className="text-sm text-mute mb-3">One email each morning (around 9 AM IST) only on days that need you: a SIP due, a goal payment coming up, or a rule of yours that matched. SIP emails ask "did you do it?" with a one-tap answer.</p>
        <label className="flex items-center gap-3 text-sm"><input type="checkbox" className="w-5 h-5 accent-[var(--brand)]" checked={ff.data?.prefs?.emailReminders !== false} onChange={async (e) => { try { await api("/api/factfind", { method: "PUT", body: { prefs: { emailReminders: e.target.checked } } }); ff.reload(); setMsg({ ok: e.target.checked ? "Email reminders on" : "Email reminders off" }); } catch (er: any) { setMsg({ e: er.message }); } }} />Send me reminders</label>
        <button className="btn mt-3" onClick={async () => { try { const r = await api("/api/email/test", { method: "POST" }); setMsg(r.sent ? { ok: "Test email sent. Check your inbox." } : { e: r.reason || "Could not send" }); } catch (er: any) { setMsg({ e: er.message }); } }}>Send a test email</button>
      </Card>
      <Card title="Appearance"><ThemeToggle /></Card>
      <Card title="Data protection" right={<ShieldCheck className="text-brand" size={18} />}>
        {sec.data ? (<div className="space-y-2 text-sm">
          <p>Your profile, answers, merchants, notes, payee and wallet details are encrypted before they're stored. <b>{sec.data.encryptedFields}</b> sensitive fields protected{sec.data.plaintextFields > 0 ? <>, <b className="text-warn">{sec.data.plaintextFields}</b> older ones not yet converted</> : ""}.</p>
          <ul className="text-mute list-disc pl-5 space-y-1"><li>{sec.data.cipher}</li><li>{sec.data.keyProtection}</li></ul>
          <p className="text-[11px] text-mute">Amounts, dates and categories stay readable so totals and charts work. Passwords are hashed with scrypt and never stored.</p>
        </div>) : <p className="text-sm text-mute">Loading…</p>}
      </Card>
      <Card title="Your data">
        <div className="flex flex-wrap gap-3">
          <a className="btn" href="/api/export" download>Export everything (JSON)</a>
          <button className="btn" onClick={async () => { await api("/api/auth/logout", { method: "POST" }); window.location.href = "/login"; }}>Sign out</button>
          <button className="btn btn-danger" onClick={async () => { if (confirm("Permanently delete your account and ALL data? This cannot be undone.")) { try { await api("/api/export", { method: "DELETE" }); window.location.href = "/signup"; } catch (e: any) { setMsg({ e: e.message }); } } }}>Delete account & data</button>
        </div>
      </Card>
    </div>
  );
}
