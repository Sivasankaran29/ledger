"use client";
import { useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, Empty, Loading, Msg, Progress, Stat, inr, monthNow, useApi } from "@/components/ui";
import TodayCard from "@/components/TodayCard";
import { Flag, Send, Sparkles, Target, TrendingUp } from "lucide-react";

const COLORS = ["#6ee7b7", "#38bdf8", "#a78bfa", "#fbbf24", "#fb7185", "#f472b6", "#34d399", "#60a5fa"];
const shift = (m: string, d: number) => { const [y, mo] = m.split("-").map(Number); return new Date(Date.UTC(y, mo - 1 + d, 1)).toISOString().slice(0, 7); };
const label = (m: string) => new Date(m + "-01T00:00:00Z").toLocaleString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });

export default function Home() {
  const [month, setMonth] = useState(monthNow());
  const { data: o, error, loading } = useApi<any>(`/api/overview?month=${month}`);
  if (loading && !o) return <Loading />;
  if (error) return <Msg error={error} />;
  if (!o) return null;
  const { summary: s, plan, emergency: ef, safeToSpend: sts } = o;
  const allocation = [
    { name: "Essentials", v: plan.needs }, { name: "Emergency fund", v: plan.emergency }, { name: "Insurance", v: plan.insurance },
    { name: "Debt prepay", v: plan.debtPrepay }, { name: "SIPs / invest", v: plan.invest }, { name: "Wants", v: plan.wants },
  ].filter((a) => a.v > 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-full grid place-items-center font-bold bg-brand2/15 text-brand2">{o.profile.fullName.slice(0, 1).toUpperCase()}</span>
          <div><h1 className="text-xl font-semibold leading-tight">Hi {o.profile.fullName.split(" ")[0]}</h1><p className="text-mute text-sm">{o.profile.profession} · {label(month)}</p></div>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn !px-3" aria-label="Previous month" onClick={() => setMonth(shift(month, -1))}>‹</button>
          <input className="input !w-40" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Month" />
          <button className="btn !px-3" aria-label="Next month" onClick={() => setMonth(shift(month, 1))}>›</button>
        </div>
      </header>

      <section className="hero p-6" aria-label="Safe to spend">
        <div className="text-sm opacity-90">Safe to spend today</div>
        <div className="num text-4xl md:text-5xl font-bold mt-1">{inr(Math.max(0, sts.perDay))}</div>
        <div className="text-sm opacity-90 mt-2">{sts.remaining >= 0 ? `${inr(sts.remaining)} left of your spending money this month · ${sts.daysLeft} days to go` : "You've used this month's spending money. Hold off on extras."}</div>
        <div className="grid grid-cols-3 gap-3 mt-5 text-sm">
          <div><div className="opacity-80 text-xs">Spent</div><div className="num font-semibold">{inr(s.totalSpend)}</div></div>
          <div><div className="opacity-80 text-xs">{s.totalIncome > 0 ? "Income received" : "Planned income"} <Link href="/budget" className="underline ml-1" aria-label="Edit income">edit</Link></div><div className="num font-semibold">{inr(s.totalIncome > 0 ? s.totalIncome : plan.income)}</div></div>
          <div><div className="opacity-80 text-xs">Net worth</div><div className="num font-semibold">{inr(o.netWorth)}</div></div>
        </div>
      </section>

      <nav aria-label="Quick actions" className="grid grid-cols-5 gap-2">
        {[{ href: "/pay", label: "Pay", I: Send }, { href: "/sips", label: "SIPs", I: Target }, { href: "/goals", label: "Goals", I: Flag }, { href: "/invest#amount", label: "Invest", I: TrendingUp }, { href: "/advisor", label: "Ask", I: Sparkles }].map(({ href, label: l, I }) => (
          <Link key={href} href={href} className="qa"><span><I size={22} /></span>{l}</Link>
        ))}
      </nav>

      <TodayCard />

      {o.plan.warnings.map((w: string) => <Msg key={w} error={w} />)}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Spent this month" value={inr(s.totalSpend)} sub={`${s.count} transactions · last month ${inr(o.prevSummary.totalSpend)}`} />
        <Stat label="Income received" value={inr(s.totalIncome)} sub={`Planned ${inr(plan.income)}`} tone="good" />
        <Stat label="Savings rate" value={`${plan.savingsRate}%`} sub="Of income, as planned" tone="good" />
        <Stat label="Net worth (estimate)" value={inr(o.netWorth)} sub="Savings + investments − debt" />
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card title="Where your income should go" className="lg:col-span-2">
          <div className="space-y-3">
            {allocation.map((a, i) => (
              <div key={a.name}>
                <div className="flex justify-between text-sm"><span>{a.name}</span><span className="num">{inr(a.v)} <span className="text-mute">· {plan.income ? Math.round((a.v / plan.income) * 100) : 0}%</span></span></div>
                <div className="bar mt-1"><i style={{ width: `${plan.income ? (a.v / plan.income) * 100 : 0}%`, background: COLORS[i % COLORS.length] }} /></div>
              </div>
            ))}
          </div>
          {plan.steps.length > 0 && (<ul className="mt-4 text-sm text-mute list-disc pl-5 space-y-1">{plan.steps.map((st: string) => <li key={st}>{st}</li>)}</ul>)}
        </Card>

        <Card title="Emergency fund" right={<Link href="/savings" className="text-xs text-brand2">Details</Link>}>
          <div className="num text-3xl font-semibold">{ef.fundedPct}%</div>
          <div className="text-xs text-mute mb-2">{inr(ef.current)} of {inr(ef.target)} · {ef.months} months</div>
          <Progress value={ef.fundedPct} tone={ef.fundedPct < 34 ? "bad" : ef.fundedPct < 100 ? "warn" : undefined} />
          <p className="text-sm text-mute mt-3">{ef.gap > 0 ? `Save ${inr(ef.suggestedMonthly)}/month to be fully covered in ${ef.monthsToFillAtSuggested ?? "…"} months.` : "Fully funded. Nice work."}</p>
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card title="Last 6 months" className="lg:col-span-2">
          {o.trend.every((t: any) => !t.income && !t.spend) ? <Empty>No history yet. Import a statement to see your trend.</Empty> : <div className="h-60">
            <ResponsiveContainer>
              <BarChart data={o.trend}>
                <CartesianGrid stroke="var(--line)" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: "var(--mute)", fontSize: 11 }} tickFormatter={(m) => m.slice(5)} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "var(--mute)", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} width={40} />
                <Tooltip formatter={(v: any) => inr(Number(v))} contentStyle={{ background: "var(--panel)", border: "1px solid var(--line)", borderRadius: 12 }} cursor={{ fill: "rgba(120,130,160,.10)" }} />
                <Bar dataKey="income" fill="#38bdf8" radius={[6, 6, 0, 0]} name="Income" />
                <Bar dataKey="spend" fill="#6ee7b7" radius={[6, 6, 0, 0]} name="Spend" />
              </BarChart>
            </ResponsiveContainer>
          </div>}
        </Card>
        <Card title="Spending by category">
          {s.categories.length === 0 ? <Empty>No spending yet. <Link className="text-brand2" href="/transactions">Import a statement</Link>.</Empty> : (
            <>
              <div className="h-40"><ResponsiveContainer><PieChart><Pie data={s.categories} dataKey="amount" nameKey="name" innerRadius={42} outerRadius={70} paddingAngle={2} stroke="none">{s.categories.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Pie><Tooltip formatter={(v: any) => inr(Number(v))} contentStyle={{ background: "var(--panel)", border: "1px solid var(--line)", borderRadius: 12 }} /></PieChart></ResponsiveContainer></div>
              <ul className="text-sm space-y-1 mt-2">{s.categories.slice(0, 5).map((c: any, i: number) => <li key={c.name} className="flex justify-between"><span><i className="inline-block w-2 h-2 rounded-full mr-2" style={{ background: COLORS[i % COLORS.length] }} />{c.name}</span><span className="num">{inr(c.amount)}</span></li>)}</ul>
            </>
          )}
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card title="What changed vs last month">
          {o.changes.length === 0 ? <Empty>Nothing to compare yet.</Empty> : <ul className="text-sm space-y-2">{o.changes.map((c: any) => <li key={c.name} className="flex justify-between"><span>{c.name}</span><span className={`num ${c.delta > 0 ? "text-bad" : "text-brand"}`}>{c.delta > 0 ? "+" : ""}{inr(c.delta)}</span></li>)}</ul>}
        </Card>
        <Card title="Recurring bills & subscriptions">
          {o.recurring.length === 0 ? <Empty>Detected after 3+ months of data.</Empty> : <ul className="text-sm space-y-2">{o.recurring.slice(0, 6).map((r: any) => <li key={r.merchant} className="flex justify-between"><span>{r.merchant}{r.changed && <span className="chip ml-2 !text-warn">amount changed</span>}</span><span className="num">{inr(r.amount)}</span></li>)}</ul>}
        </Card>
        <Card title="Heads-up">
          <ul className="text-sm space-y-2">
            {o.budgets.filter((b: any) => b.status !== "ok").map((b: any) => <li key={b.category} className={b.status === "over" ? "text-bad" : "text-warn"}>{b.category}: {b.status === "over" ? "over budget" : "on track to exceed"} ({inr(b.spent)} / {inr(b.limit)})</li>)}
            {o.anomalies.unusual.map((t: any) => <li key={t.id} className="text-warn">Unusual {t.category} spend: {inr(t.amount)} at {t.merchant}</li>)}
            {o.anomalies.duplicates.length > 0 && <li className="text-warn">Possible duplicate charges detected ({o.anomalies.duplicates.length}).</li>}
            {o.insurance.filter((i: any) => i.gap > 0).map((i: any) => <li key={i.kind} className="text-warn">{i.kind} gap: {inr(i.gap)}</li>)}
            {o.budgets.every((b: any) => b.status === "ok") && o.anomalies.unusual.length === 0 && o.insurance.every((i: any) => i.gap === 0) && <li className="text-mute">All clear.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
