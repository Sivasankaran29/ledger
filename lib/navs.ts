import { parseNavs, type Nav, type FundMeta } from "./sip";

const cache = new Map<string, { t: number; navs: Nav[]; meta: FundMeta }>();
const TTL = 6 * 3600 * 1000;

async function get(url: string, ms = 15000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: "no-store" });
    if (!r.ok) throw new Error(`NAV source returned ${r.status}`);
    return await r.json();
  } finally { clearTimeout(timer); }
}

export async function searchFunds(q: string): Promise<{ code: string; name: string }[]> {
  const j = await get(`https://api.mfapi.in/mf/search?q=${encodeURIComponent(q.slice(0, 60))}`);
  return (Array.isArray(j) ? j : []).slice(0, 12).map((x: any) => ({ code: String(x.schemeCode), name: String(x.schemeName) }));
}

/** Full NAV history for a mutual fund scheme (free AMFI data via mfapi.in). Returns null if unavailable. */
export async function getFund(code: string): Promise<{ navs: Nav[]; meta: FundMeta } | null> {
  if (!/^\d{3,7}$/.test(code)) return null;
  const hit = cache.get(code);
  if (hit && Date.now() - hit.t < TTL) return hit;
  try {
    const j = await get(`https://api.mfapi.in/mf/${code}`);
    const navs = parseNavs(j?.data ?? []);
    if (navs.length < 2) return null;
    const v = { t: Date.now(), navs, meta: (j.meta ?? null) as FundMeta };
    cache.set(code, v);
    return v;
  } catch { return hit ?? null; }
}
