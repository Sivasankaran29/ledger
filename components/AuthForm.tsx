"use client";
import { useState } from "react";
import Link from "next/link";
import { Field, Msg, api } from "./ui";
import Logo from "./Logo";

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const [f, setF] = useState({ name: "", email: "", password: "", passcode: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const r = await api(`/api/auth/${mode}`, { method: "POST", body: f });
      window.location.href = r.onboarded ? "/" : "/onboarding";
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <main className="min-h-screen grid place-items-center p-6">
      <form onSubmit={submit} className="glass p-8 w-full max-w-md space-y-4">
        <div>
          <Logo size={40} />
          <h1 className="text-2xl font-semibold mt-3">{mode === "signup" ? "Create your account" : "Welcome back"}</h1>
          <p className="text-mute text-sm mt-1">{mode === "signup" ? "Next, we'll learn about you and your work to build a plan that fits." : "Sign in to your money dashboard."}</p>
        </div>
        {mode === "signup" && <Field label="Full name"><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" /></Field>}
        <Field label="Email"><input className="input" type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></Field>
        <Field label="Password" hint={mode === "signup" ? "At least 8 characters" : undefined}><input className="input" type="password" required minLength={mode === "signup" ? 8 : 1} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete={mode === "signup" ? "new-password" : "current-password"} /></Field>
        {mode === "signup" && <Field label="Sign-up passcode" hint="Ask the owner of this app for the passcode"><input className="input" type="password" required value={f.passcode} onChange={(e) => setF({ ...f, passcode: e.target.value })} autoComplete="off" /></Field>}
        <Msg error={err} />
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}</button>
        <p className="text-sm text-mute text-center">{mode === "signup" ? <>Already have an account? <Link className="text-brand2" href="/login">Sign in</Link></> : <>New here? <Link className="text-brand2" href="/signup">Create an account</Link></>}</p>
      </form>
    </main>
  );
}
