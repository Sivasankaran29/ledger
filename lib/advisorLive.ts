import { fetchCloses } from "./market";
import { fetchNews, marketSnapshot } from "./live";
import { computeMetrics } from "./finance";

const STOP = new Set(["I", "A", "AM", "PM", "IN", "IS", "IT", "OK", "SIP", "EMI", "FD", "RD", "PPF", "NPS", "ELSS", "ETF", "IPO", "NSE", "BSE", "AI", "ME", "MY", "OF", "TO", "ON", "OR", "AND", "THE", "FOR", "CAN", "HOW", "WHAT", "WHY", "WHEN", "ARE", "YOU", "INR", "GST", "TAX", "UPI", "KYC", "PAN", "SEBI", "RBI", "PE", "EPS", "ROE", "RSI", "IT", "US", "UK", "NAV", "MF"]);
const MARKETY = /(market|nifty|sensex|stock|share|portfolio|price|news|holding|index|rally|crash|fall|rise)/i;

/** Tickers mentioned in the question (ALL CAPS words), plus the user's own holdings if the question is about the portfolio. */
export function pickSymbols(question: string, holdings: string[], max = 3): string[] {
  const found = [...question.matchAll(/\b[A-Z][A-Z0-9&-]{1,14}\b/g)].map((m) => m[0]).filter((w) => !STOP.has(w));
  const out = [...new Set(found)];
  if (/portfolio|holding|my stocks|my shares/i.test(question)) for (const h of holdings) if (!out.includes(h.toUpperCase())) out.push(h.toUpperCase());
  return out.slice(0, max);
}

export function wantsLiveData(question: string, symbols: string[]) { return symbols.length > 0 || MARKETY.test(question); }

/** Facts fetched just now from free sources. The model is told to use only these for anything current. */
export async function liveContext(question: string, holdings: string[]): Promise<string | null> {
  const symbols = pickSymbols(question, holdings);
  if (!wantsLiveData(question, symbols)) return null;
  const lines: string[] = [`LIVE DATA (fetched ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC from free sources; may be delayed or incomplete):`];
  const m = await marketSnapshot().catch(() => null);
  if (m?.nifty || m?.sensex) lines.push(`Indices: ${[m.nifty, m.sensex].filter(Boolean).map((x: any) => `${x.name} ${x.price.toFixed(0)} (${x.changePct >= 0 ? "+" : ""}${x.changePct}% on the day)`).join("; ")}.`);
  else lines.push("Indices: not available right now.");
  for (const s of symbols) {
    const d = await fetchCloses(s);
    if ("error" in d) { lines.push(`${s}: no price data (${d.error}).`); continue; }
    const mt = computeMetrics(d.closes, 0);
    lines.push(`${s}: price ${d.price}, RSI(14) ${mt.rsi?.toFixed(0) ?? "n/a"}, 50-day avg ${mt.sma50?.toFixed(1) ?? "n/a"}, 200-day avg ${mt.sma200?.toFixed(1) ?? "n/a"}, ${mt.drop_from_high?.toFixed(1)}% below 52-week high.`);
    const news = await fetchNews(`${s} share`, 3);
    if (news.length) lines.push(`${s} recent headlines: ${news.map((n) => `"${n.title}" (${n.source || "news"}, ${n.published.slice(5, 16)})`).join(" | ")}`);
  }
  if (!symbols.length && /news|market|nifty|sensex/i.test(question)) {
    const n = await fetchNews("Indian stock market Sensex Nifty", 4);
    if (n.length) lines.push(`Market headlines: ${n.map((x) => `"${x.title}" (${x.source || "news"})`).join(" | ")}`);
  }
  return lines.join("\n");
}
