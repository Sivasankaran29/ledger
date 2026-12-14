import { guarded, json } from "@/lib/api";
import { buildDigest } from "@/lib/digest";

export const maxDuration = 60;

export const GET = guarded(async (req, { uid, profile }) => {
  const origin = new URL(req.url).origin;
  const d = await buildDigest(uid, profile, origin, { withNews: true });
  const { sips, missedSips, ...rest } = d; void sips;
  return json({ ...rest, missedSips: missedSips.map((m) => ({ name: m.name, amount: m.amount, date: m.date })), disclaimer: "Alerts come from rules you set. They are prompts to review, not recommendations to buy or sell. Market data is free and may be delayed." });
});
