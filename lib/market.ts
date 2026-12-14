export function yahooSymbol(s: string) {
  s = s.trim().toUpperCase();
  if (!s) return s;
  if (/\.(NS|BO)$/.test(s) || s.startsWith("^") || s.includes("=")) return s;
  return `${s}.NS`;
}

export async function fetchCloses(symbol: string): Promise<{ closes: number[]; price: number; currency?: string } | { error: string }> {
  const sym = yahooSymbol(symbol);
  if (!/^[\^A-Z0-9.=&-]{1,20}$/.test(sym)) return { error: "Invalid symbol" };
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 12000);
    const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=1y&interval=1d`, { headers: { "User-Agent": "Mozilla/5.0" }, signal: ctl.signal, cache: "no-store" });
    clearTimeout(t);
    if (!r.ok) return { error: `Market data unavailable (${r.status})` };
    const j = await r.json();
    const res = j?.chart?.result?.[0];
    const closes: number[] = (res?.indicators?.quote?.[0]?.close ?? []).filter((x: any) => typeof x === "number");
    if (!closes.length) return { error: "No data for symbol" };
    return { closes, price: res?.meta?.regularMarketPrice ?? closes[closes.length - 1], currency: res?.meta?.currency };
  } catch (e: any) {
    return { error: "Market data unreachable" };
  }
}
