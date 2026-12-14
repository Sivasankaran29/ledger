import { currentUserId, loadProfile } from "@/lib/auth";
import { run } from "@/lib/db";
import { bad, json, body } from "@/lib/api";
import { encField } from "@/lib/crypto";
import { normalizeProfile, validateProfile, emergencyFundPlan, monthlyPlan, insuranceGaps, suggestedAllocation } from "@/lib/finance";

export async function GET() {
  const uid = await currentUserId();
  if (!uid) return bad("Not signed in", 401);
  const p = await loadProfile(uid);
  return json({ profile: p?.profile ?? null, onboarded: !!p?.onboarded });
}

export async function PUT(req: Request) {
  const uid = await currentUserId();
  if (!uid) return bad("Not signed in", 401);
  const raw = await body(req);
  const negative = ["monthlyIncome", "otherIncome", "rent", "emi", "essentials", "liquidSavings", "investments", "totalDebt", "dependents"].find((k) => raw[k] !== undefined && raw[k] !== "" && Number(raw[k]) < 0);
  if (negative) return bad("Amounts cannot be negative");
  const errors = validateProfile(normalizeProfile(raw));
  if (errors.length) return json({ error: errors[0], errors }, 400);
  const profile = normalizeProfile(raw);
  await run(
    `INSERT INTO profiles (user_id, data, onboarded, updated_at) VALUES (?,?,1,CURRENT_TIMESTAMP)
     ON CONFLICT(user_id) DO UPDATE SET data=excluded.data, onboarded=1, updated_at=CURRENT_TIMESTAMP`,
    [uid, await encField(uid, "profiles.data", JSON.stringify(profile))]
  );
  const ef = emergencyFundPlan(profile);
  return json({ ok: true, plan: monthlyPlan(profile, ef), emergency: ef, insurance: insuranceGaps(profile), allocation: suggestedAllocation(profile) });
}
