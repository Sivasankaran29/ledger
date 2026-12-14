import { guarded, json, bad, body } from "@/lib/api";
import { buildOverview } from "@/lib/overview";
import { ask, SYSTEM } from "@/lib/llm";
import { buildContext, fallbackAnswer, isTradeAdviceRequest, TRADE_REPLY } from "@/lib/advisor";
import { rateLimit } from "@/lib/auth";
import { liveContext } from "@/lib/advisorLive";

export const maxDuration = 60;

export const POST = guarded(async (req, { uid, profile }) => {
  if (!rateLimit(`advisor:${uid}`, 20)) return bad("Slow down a little", 429);
  const b = await body(req);
  const question = String(b.question || "").trim().slice(0, 600);
  if (!question) return bad("Ask a question");
  if (isTradeAdviceRequest(question)) return json({ answer: TRADE_REPLY, source: "policy" });
  const o = await buildOverview(uid, profile);
  const live = await liveContext(question, o.portfolio.rows.map((x: any) => String(x.symbol))).catch(() => null);
  const history = Array.isArray(b.history) ? b.history.slice(-6).filter((m: any) => m && (m.role === "user" || m.role === "assistant")).map((m: any) => ({ role: m.role, content: String(m.content).slice(0, 800) })) : [];
  const res = await ask([
    { role: "system", content: `${SYSTEM}\n\nCONTEXT:\n${buildContext(o, profile)}${live ? `\n\n${live}\nFor anything current (prices, news, index levels) use ONLY the LIVE DATA above. If a figure is missing there, say you don't have it. Describe facts and what the user's own rules say; never tell them to buy or sell.` : ""}` },
    ...history,
    { role: "user", content: question },
  ]);
  if (res) return json({ answer: res.text, source: res.provider });
  return json({ answer: fallbackAnswer(question, o, profile), source: "built-in" });
});
