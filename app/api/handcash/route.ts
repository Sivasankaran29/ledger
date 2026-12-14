import { guarded, json } from "@/lib/api";

/** HandCash Connect needs an app id/secret from HandCash's developer dashboard. Report readiness honestly. */
export const GET = guarded(async () => {
  const configured = !!(process.env.HANDCASH_APP_ID && process.env.HANDCASH_APP_SECRET);
  return json({
    configured,
    mode: "manual",
    message: configured
      ? "HandCash credentials found. Payments are still confirmed manually in the HandCash app."
      : "HandCash is in manual mode: save your handle, set a per-payment cap, and approve each payment in the HandCash app.",
  });
});
