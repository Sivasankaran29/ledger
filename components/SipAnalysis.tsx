"use client";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, Empty, Loading, Msg, inr, useApi } from "./ui";

const METHOD: Record<string, { label: string; tip: string }> = {
  nav: { label: "Real NAV history", tip: "Your SIP replayed on the fund's actual daily NAV" },
  entered: { label: "Your entered value", tip: "Based on the current value you typed in" },
  assumed: { label: "Assumed 12%/yr", tip: "An estimate; link a fund for real numbers" },
};
const tone = { good: "text-brand", warn: "text-warn", info: "text-mute" } as const;
const dot = { good: "bg-brand", warn: "bg-warn", info: "bg-mute" } as const;

export default function SipAnalysis() {
  const { data, loading, error } = useApi<any>("/api/sip-analysis");
  if (loading && !data) return <Card title="SIP returns so far"><Loading /></Card>;
  if (error) return <Card title="SIP returns so far"><Msg error={error} /></Card>;
  if (!data || data.items.length === 0) return <Card title="SIP returns so far"><Empty>Add a SIP below to see how it has performed since it started.</Empty></Card>;
  const T = data.totals;
  return (
    <>
      <Card title="SIP returns so far (start date → today)" right={<span className="text-xs text-mute">as of {data.asOf}</span>}>
        <div className="grid grid-cols-3 gap-3 mb-5">
          <div><div className="text-xs text-mute">Invested</div><div className="num text-xl font-semibold">{inr(T.invested)}</div></div>
          <div><div className="text-xs text-mute">Estimated value</div><div className="num text-xl font-semibold">{inr(T.value)}</div></div>
          <div><div className="text-xs text-mute">Gain</div><div className={`num text-xl font-semibold ${T.gain >= 0 ? "text-brand" : "text-bad"}`}>{inr(T.gain)} ({T.gainPct}%)</div></div>
        </div>
        {data.unavailable.length > 0 && <Msg error={`Couldn't load NAV data for: ${data.unavailable.join(", ")}. Showing estimates instead; try again shortly.`} />}
        <div className="space-y-6 mt-2">
          {data.items.map((a: any) => (
            <div key={a.id} className="glass p-4 !bg-panel2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><b>{a.name}</b>{a.fundName && a.fundName !== a.name && <div className="text-xs text-mute">{a.fundName}</div>}</div>
                <span className="chip" title={METHOD[a.method].tip}>{METHOD[a.method].label}</span>
              </div>
              {a.instalments === 0 ? <div className="text-sm text-mute mt-2">No instalments yet.</div> : (<>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm mt-3">
                  <div><div className="text-xs text-mute">Instalments</div><div className="num">{a.instalments} ({a.months} mo)</div></div>
                  <div><div className="text-xs text-mute">Invested</div><div className="num">{inr(a.invested)}</div></div>
                  <div><div className="text-xs text-mute">Value</div><div className="num">{inr(a.value)}</div></div>
                  <div><div className="text-xs text-mute">Gain</div><div className={`num ${a.gain >= 0 ? "text-brand" : "text-bad"}`}>{inr(a.gain)} ({a.gainPct}%)</div></div>
                  <div><div className="text-xs text-mute">Annualised (XIRR)</div><div className="num">{a.xirr !== null && a.xirrReliable ? `${(a.xirr * 100).toFixed(1)}%` : a.xirr !== null ? "too early" : "n/a"}</div></div>
                </div>
                <div className="h-40 mt-3">
                  <ResponsiveContainer>
                    <AreaChart data={a.series}>
                      <CartesianGrid stroke="var(--line)" vertical={false} />
                      <XAxis dataKey="date" tick={{ fill: "var(--mute)", fontSize: 10 }} tickFormatter={(d) => d.slice(2, 7)} axisLine={false} tickLine={false} minTickGap={30} />
                      <YAxis tick={{ fill: "var(--mute)", fontSize: 10 }} axisLine={false} tickLine={false} width={44} tickFormatter={(v) => (v >= 100000 ? `${(v / 100000).toFixed(1)}L` : v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                      <Tooltip formatter={(v: any) => inr(Number(v))} contentStyle={{ background: "var(--panel)", border: "1px solid var(--line)", borderRadius: 12 }} />
                      <Area type="monotone" dataKey="invested" name="Invested" stroke="#38bdf8" fill="rgba(56,189,248,.12)" strokeWidth={2} />
                      <Area type="monotone" dataKey="value" name="Value" stroke="#6ee7b7" fill="rgba(110,231,183,.15)" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </>)}
            </div>
          ))}
        </div>
        <p className="text-[11px] text-mute mt-4">{data.disclaimer}</p>
      </Card>
      <Card title="What could make your SIPs better">
        {data.insights.length === 0 ? <Empty>Nothing to flag.</Empty> : (
          <ul className="space-y-3">{data.insights.map((i: any, k: number) => <li key={k} className={`text-sm flex gap-3 ${tone[i.tone as keyof typeof tone]}`}><i className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${dot[i.tone as keyof typeof dot]}`} /><span className={i.tone === "info" ? "" : "text-ink"}>{i.text}</span></li>)}</ul>
        )}
        <p className="text-[11px] text-mute mt-3">General suggestions from your own numbers. Not personal investment advice, and no specific fund is recommended.</p>
      </Card>
    </>
  );
}
