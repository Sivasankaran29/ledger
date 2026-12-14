import { maskPII } from "./finance";

type Msg = { role: "system" | "user" | "assistant"; content: string };
type Provider = { name: string; call: (m: Msg[]) => Promise<string> };

async function post(url: string, headers: Record<string, string>, body: unknown, ms = 45000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: ctl.signal });
    if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
    return await r.json();
  } finally { clearTimeout(t); }
}

function providers(): Provider[] {
  const e = process.env;
  const list: Provider[] = [];
  if (e.OLLAMA_API_KEY || e.OLLAMA_HOST?.startsWith("http://")) {
    const host = (e.OLLAMA_HOST || "https://ollama.com").replace(/\/$/, "");
    list.push({ name: "ollama", call: async (messages) => {
      const j = await post(`${host}/api/chat`, e.OLLAMA_API_KEY ? { Authorization: `Bearer ${e.OLLAMA_API_KEY}` } : {}, { model: e.OLLAMA_MODEL || "gpt-oss:120b", messages, stream: false });
      return j.message?.content ?? "";
    } });
  }
  if (e.GROQ_API_KEY) list.push({ name: "groq", call: async (messages) => {
    const j = await post("https://api.groq.com/openai/v1/chat/completions", { Authorization: `Bearer ${e.GROQ_API_KEY}` }, { model: e.GROQ_MODEL || "openai/gpt-oss-120b", messages });
    return j.choices?.[0]?.message?.content ?? "";
  } });
  if (e.GEMINI_API_KEY) list.push({ name: "gemini", call: async (messages) => {
    const sys = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n");
    const contents = messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
    const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${e.GEMINI_MODEL || "gemini-2.0-flash"}:generateContent`, { "x-goog-api-key": e.GEMINI_API_KEY! }, { systemInstruction: { parts: [{ text: sys }] }, contents });
    return j.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join("") ?? "";
  } });
  if (e.OPENROUTER_API_KEY) list.push({ name: "openrouter", call: async (messages) => {
    const j = await post("https://openrouter.ai/api/v1/chat/completions", { Authorization: `Bearer ${e.OPENROUTER_API_KEY}` }, { model: e.OPENROUTER_MODEL || "openai/gpt-oss-120b:free", messages });
    return j.choices?.[0]?.message?.content ?? "";
  } });
  return list;
}

export function llmConfigured() { return providers().length > 0; }

export const SYSTEM = `You are Ledger, a personal finance assistant for one user in India (amounts in INR).
Rules:
- Use ONLY the numbers in the CONTEXT block. Never invent figures or do your own arithmetic on large sums; quote the provided totals.
- You are not a licensed investment adviser. Do not tell the user to buy or sell a specific stock, fund or crypto, and do not predict prices. For investing questions, explain trade-offs, point to the user's own data and rules, and suggest consulting a SEBI-registered adviser for personal recommendations.
- Be concise, concrete and kind. Prefer short bullet points. If data is missing, say what to add.`;

export async function ask(messages: Msg[]): Promise<{ text: string; provider: string } | null> {
  const safe = messages.map((m) => ({ ...m, content: m.role === "system" ? m.content : maskPII(m.content) }));
  const errors: string[] = [];
  for (const p of providers()) {
    try {
      const text = (await p.call(safe)).trim();
      if (text) return { text, provider: p.name };
    } catch (e: any) { errors.push(`${p.name}: ${e.message}`); }
  }
  if (errors.length) console.warn("LLM providers failed:", errors.join(" | "));
  return null;
}
