import { guarded, json, bad } from "@/lib/api";
import { searchFunds } from "@/lib/navs";

export const GET = guarded(async (req) => {
  const q = (new URL(req.url).searchParams.get("q") || "").trim();
  if (q.length < 3) return bad("Type at least 3 letters of the fund name");
  try { return json({ items: await searchFunds(q) }); } catch { return bad("Fund search is unavailable right now. Try again shortly.", 502); }
});
