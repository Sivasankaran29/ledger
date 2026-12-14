"use client";
import { useCallback, useEffect, useState } from "react";

export const inr = (n: number | null | undefined) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n || 0);
export const pct = (n: number) => `${Math.round(n)}%`;

export async function api<T = any>(url: string, opts?: { method?: string; body?: any }): Promise<T> {
  const r = await fetch(url, { method: opts?.method || "GET", headers: opts?.body ? { "Content-Type": "application/json" } : undefined, body: opts?.body ? JSON.stringify(opts.body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 403 && j.onboarding) { window.location.href = "/onboarding"; throw new Error("Complete onboarding first"); }
  if (r.status === 401) { window.location.href = "/login"; throw new Error("Please sign in"); }
  if (!r.ok) throw new Error(j.error || "Something went wrong");
  return j;
}

export function useApi<T = any>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    if (!url) return;
    try { setError(""); setData(await api<T>(url)); } catch (e: any) { setError(e.message); } finally { setLoading(false); }
  }, [url]);
  useEffect(() => { setLoading(true); load(); }, [load]);
  return { data, error, loading, reload: load };
}

export function Card({ title, right, children, className = "" }: { title?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`glass p-5 ${className}`}>
      {(title || right) && <div className="flex items-center justify-between mb-3"><h2 className="text-[13px] font-semibold text-mute tracking-wide">{title}</h2>{right}</div>}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "good" | "bad" | "warn" }) {
  const c = tone === "good" ? "text-brand" : tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : "text-ink";
  return (<div className="glass p-4"><div className="text-xs text-mute">{label}</div><div className={`num text-2xl font-semibold mt-1 ${c}`}>{value}</div>{sub && <div className="text-xs text-mute mt-1">{sub}</div>}</div>);
}

export function Progress({ value, tone }: { value: number; tone?: "bad" | "warn" }) {
  const bg = tone === "bad" ? "linear-gradient(90deg,#fb7185,#f43f5e)" : tone === "warn" ? "linear-gradient(90deg,#fbbf24,#f59e0b)" : undefined;
  return <div className="bar"><i style={{ width: `${Math.min(100, Math.max(0, value))}%`, background: bg }} /></div>;
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (<label className="block"><span className="label">{label}</span>{children}{hint && <span className="block text-[11px] text-mute mt-1">{hint}</span>}</label>);
}

export function Msg({ error, ok }: { error?: string; ok?: string }) {
  if (error) return <div role="alert" className="text-sm text-bad bg-bad/10 border border-bad/30 rounded-xl px-3 py-2">{error}</div>;
  if (ok) return <div role="status" className="text-sm text-brand bg-brand/10 border border-brand/30 rounded-xl px-3 py-2">{ok}</div>;
  return null;
}

export function Loading() {
  return (<div className="space-y-4 p-2" aria-busy="true" aria-label="Loading"><div className="skeleton h-8 w-56" /><div className="grid grid-cols-2 lg:grid-cols-4 gap-4"><div className="skeleton h-24" /><div className="skeleton h-24" /><div className="skeleton h-24" /><div className="skeleton h-24" /></div><div className="skeleton h-56" /></div>);
}
export function Empty({ children }: { children: React.ReactNode }) { return <div className="text-mute text-sm py-6 text-center">{children}</div>; }
export const monthNow = () => new Date().toISOString().slice(0, 7);
