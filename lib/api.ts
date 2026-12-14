import { NextResponse } from "next/server";
import { currentUserId, loadProfile } from "./auth";
import type { Profile } from "./finance";

export const json = (data: any, status = 200) => NextResponse.json(data, { status });
export const bad = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });

type Ctx = { uid: number; profile: Profile };

/** Wrap a handler: requires login AND completed onboarding. */
export function guarded(fn: (req: Request, ctx: Ctx, params: any) => Promise<Response>) {
  return async (req: Request, extra?: { params: Promise<any> }) => {
    try {
      const uid = await currentUserId();
      if (!uid) return bad("Not signed in", 401);
      const p = await loadProfile(uid);
      if (!p?.onboarded) return NextResponse.json({ error: "Complete onboarding first", onboarding: true }, { status: 403 });
      return await fn(req, { uid, profile: p.profile }, extra?.params ? await extra.params : {});
    } catch (e: any) {
      console.error(e);
      return bad(e?.message?.includes("AUTH_SECRET") ? "Server misconfigured" : "Server error", 500);
    }
  };
}

export async function body<T = any>(req: Request): Promise<T> {
  try { return (await req.json()) as T; } catch { return {} as T; }
}
