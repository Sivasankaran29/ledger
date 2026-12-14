import { fetchCloses } from "./market";

export type NewsItem = { title: string; link: string; source: string; published: string };

const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").trim();

/** Parse a Google News RSS document (no API key needed). */
export function parseNewsRss(xml: string, limit = 5): NewsItem[] {
  const out: NewsItem[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const b = m[1];
    const pick = (tag: string) => { const r = b.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)); return r ? decode(r[1]) : ""; };
    let title = pick("title");
    const source = pick("source");
    if (source && title.endsWith(` - ${source}`)) title = title.slice(0, -(source.length + 3));
    const link = pick("link");
    if (title && /^https?:\/\//.test(link)) out.push({ title, link, source, published: pick("pubDate") });
    if (out.length >= limit) break;
  }
  return out;
}

const cache = new Map<string, { t: number; v: any }>();
async function cached<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
  const h = cache.get(key);
  if (h && Date.now() - h.t < ttlMs) return h.v as T;
  const v = await fn();
  cache.set(key, { t: Date.now(), v });
  return v;
}

export async function fetchNews(query: string, limit = 4): Promise<NewsItem[]> {
  const q = query.trim().slice(0, 80);
  if (!q) return [];
  return cached(`news:${q}:${limit}`, 15 * 60_000, async () => {
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 10000);
      const r = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(q + " when:7d")}&hl=en-IN&gl=IN&ceid=IN:en`, { signal: ctl.signal, cache: "no-store" });
      clearTimeout(t);
      return r.ok ? parseNewsRss(await r.text(), limit) : [];
    } catch { return []; }
  });
}

export type IndexQuote = { name: string; price: number; changePct: number } | null;
export async function marketSnapshot(): Promise<{ nifty: IndexQuote; sensex: IndexQuote; asOf: string }> {
  return cached("mkt", 5 * 60_000, async () => {
    const one = async (sym: string, name: string): Promise<IndexQuote> => {
      const r = await fetchCloses(sym);
      if ("error" in r || r.closes.length < 2) return null;
      const prev = r.closes[r.closes.length - 2];
      return { name, price: r.price, changePct: prev > 0 ? Math.round(((r.price - prev) / prev) * 10000) / 100 : 0 };
    };
    const [nifty, sensex] = await Promise.all([one("^NSEI", "Nifty 50"), one("^BSESN", "Sensex")]);
    return { nifty, sensex, asOf: new Date().toISOString() };
  });
}
