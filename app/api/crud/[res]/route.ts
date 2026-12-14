import { guarded, json, bad, body } from "@/lib/api";
import { q, run } from "@/lib/db";
import { parseDate } from "@/lib/finance";
import { encField, decFieldSafe } from "@/lib/crypto";

type FT = "s" | "n" | "n+" | "i" | "d";
const T: Record<string, { table: string; fields: Record<string, FT>; required: string[] }> = {
  goals: { table: "goals", fields: { name: "s", target: "n+", saved: "n", target_date: "d", kind: "s", priority: "n", repeat_months: "n" }, required: ["name", "target", "target_date"] },
  sips: { table: "sips", fields: { name: "s", amount: "n+", day: "i", start_date: "d", invested: "n", current_value: "n", scheme_code: "s" }, required: ["name", "amount", "start_date"] },
  holdings: { table: "holdings", fields: { symbol: "s", qty: "n+", avg_price: "n+", last_price: "n", target_price: "n", stop_pct: "n", trail_pct: "n", buy_date: "d" }, required: ["symbol", "qty", "avg_price"] },
  wallets: { table: "wallets", fields: { kind: "s", handle: "s", label: "s", cap: "n" }, required: ["kind", "handle"] },
};

function clean(cfg: (typeof T)[string], b: any, partial: boolean) {
  const out: Record<string, any> = {};
  for (const [k, t] of Object.entries(cfg.fields)) {
    if (b[k] === undefined || b[k] === null || b[k] === "") { if (!partial && cfg.required.includes(k)) throw new Error(`${k.replace("_", " ")} is required`); continue; }
    if (t === "s") { const v = String(b[k]).trim().slice(0, 100); if (!v) throw new Error(`${k} is required`); out[k] = v; }
    else if (t === "d") { const v = parseDate(String(b[k])); if (!v) throw new Error(`${k.replace("_", " ")} must be a valid date`); out[k] = v; }
    else {
      const v = Number(b[k]);
      if (!Number.isFinite(v) || v < 0 || v > 1e12) throw new Error(`${k.replace("_", " ")} must be a valid number`);
      if (t === "n+" && v <= 0) throw new Error(`${k.replace("_", " ")} must be greater than 0`);
      out[k] = t === "i" ? Math.min(28, Math.max(1, Math.floor(v))) : v;
    }
  }
  return out;
}

const cfgOf = (res: string) => T[res];

export const GET = guarded(async (_req, { uid }, { res }) => {
  const cfg = cfgOf(res); if (!cfg) return bad("Unknown resource", 404);
  const rows = await q<any>(`SELECT * FROM ${cfg.table} WHERE user_id = ? ORDER BY id DESC`, [uid]);
  if (res !== "wallets") return json({ items: rows });
  return json({ items: await Promise.all(rows.map(async (r) => ({ ...r, handle: await decFieldSafe(uid, "wallets.handle", r.handle), label: await decFieldSafe(uid, "wallets.label", r.label) }))) });
});

export const POST = guarded(async (req, { uid }, { res }) => {
  const cfg = cfgOf(res); if (!cfg) return bad("Unknown resource", 404);
  let v; try { v = clean(cfg, await body(req), false); } catch (e: any) { return bad(e.message); }
  if (res === "sips" && v.scheme_code && !/^\d{3,7}$/.test(v.scheme_code)) return bad("Invalid fund code");
  if (res === "holdings") v.symbol = String(v.symbol).toUpperCase();
  if (res === "wallets" && v.kind === "upi" && !/^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/.test(v.handle)) return bad("UPI ID must look like name@bank");
  if (res === "wallets" && !["upi", "handcash", "paytm", "gpay"].includes(v.kind)) return bad("Wallet kind must be upi, paytm, gpay or handcash");
  if (res === "wallets" && v.kind === "handcash") v.handle = v.handle.replace(/^\$/, "");
  if (res === "wallets") { v.handle = await encField(uid, "wallets.handle", v.handle); if (v.label) v.label = await encField(uid, "wallets.label", v.label); }
  if (res === "goals") {
    if (v.kind !== undefined && !["one_time", "recurring"].includes(v.kind)) return bad("Goal type must be one_time or recurring");
    if (v.priority !== undefined) v.priority = Math.min(3, Math.max(1, Math.round(v.priority)));
    if (v.repeat_months !== undefined) v.repeat_months = Math.min(60, Math.max(0, Math.round(v.repeat_months)));
    if (v.kind === "recurring" && !(v.repeat_months > 0)) return bad("Say how often it repeats (in months)");
  }
  if (res === "holdings" && v.stop_pct !== undefined && v.stop_pct > 90) return bad("Stop-loss must be below 90%");
  const keys = Object.keys(v);
  const r = await run(`INSERT INTO ${cfg.table} (user_id, ${keys.join(",")}) VALUES (?, ${keys.map(() => "?").join(",")})`, [uid, ...keys.map((k) => v[k])]);
  return json({ ok: true, id: Number(r.lastInsertRowid) });
});

export const PATCH = guarded(async (req, { uid }, { res }) => {
  const cfg = cfgOf(res); if (!cfg) return bad("Unknown resource", 404);
  const b = await body(req);
  let v; try { v = clean(cfg, b, true); } catch (e: any) { return bad(e.message); }
  const keys = Object.keys(v);
  if (!keys.length) return bad("Nothing to update");
  const r = await run(`UPDATE ${cfg.table} SET ${keys.map((k) => `${k} = ?`).join(",")} WHERE id = ? AND user_id = ?`, [...keys.map((k) => v[k]), Number(b.id), uid]);
  return r.rowsAffected ? json({ ok: true }) : bad("Not found", 404);
});

export const DELETE = guarded(async (req, { uid }, { res }) => {
  const cfg = cfgOf(res); if (!cfg) return bad("Unknown resource", 404);
  const id = Number(new URL(req.url).searchParams.get("id"));
  const r = await run(`DELETE FROM ${cfg.table} WHERE id = ? AND user_id = ?`, [id, uid]);
  return r.rowsAffected ? json({ ok: true }) : bad("Not found", 404);
});
