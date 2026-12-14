import { guarded, json } from "@/lib/api";
import { q } from "@/lib/db";
import { emergencyFundPlan, monthlyPlan } from "@/lib/finance";
import { GOAL_PRESETS, goalsBudget, incomeIdeas, planGoals } from "@/lib/goals";
import { getFactFind, istToday } from "@/lib/digest";

export const GET = guarded(async (_req, { uid, profile }) => {
  const rows = await q<any>("SELECT * FROM goals WHERE user_id = ? ORDER BY id", [uid]);
  const ff = await getFactFind(uid);
  const ef = emergencyFundPlan(profile);
  const plan = monthlyPlan(profile, ef);
  const budget = goalsBudget(plan);
  const raise = Number(ff.expectedRaisePct);
  const result = planGoals(rows.map((g) => ({ id: +g.id, name: String(g.name), target: +g.target, saved: +g.saved, target_date: String(g.target_date), kind: g.kind, priority: g.priority, repeat_months: g.repeat_months })), budget, istToday(), { monthlyIncome: profile.monthlyIncome + profile.otherIncome, expectedRaisePct: Number.isFinite(raise) && raise > 0 ? raise : undefined });
  return json({
    ...result, presets: GOAL_PRESETS, ideas: incomeIdeas(profile),
    plan: { surplus: plan.surplus, emergency: plan.emergency, insurance: plan.insurance, debtPrepay: plan.debtPrepay },
    emergencyFundedPct: ef.fundedPct,
    notes: ["Your emergency fund, insurance and debt payments come first. 15% of what's left stays free for everyday spending.", "Short goals (up to a year) assume no investment growth. Longer ones assume 5 to 7% a year. These are assumptions, not promises."],
  });
});
