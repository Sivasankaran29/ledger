import { guarded, json, bad } from "@/lib/api";
import { buildOverview } from "@/lib/overview";

export const GET = guarded(async (req, { uid, profile }) => {
  const month = new URL(req.url).searchParams.get("month") || undefined;
  if (month && !/^\d{4}-\d{2}$/.test(month)) return bad("Invalid month");
  return json({ profile, ...(await buildOverview(uid, profile, month)) });
});
