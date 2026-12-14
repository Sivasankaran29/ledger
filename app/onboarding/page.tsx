import { redirect } from "next/navigation";
import { currentUser, loadProfile } from "@/lib/auth";
import OnboardingClient from "./client";
import Logo from "@/components/Logo";

export default async function Page() {
  const u = await currentUser();
  if (!u) redirect("/login");
  const p = await loadProfile(u.id);
  if (p?.onboarded) redirect("/");
  return (
    <main className="min-h-screen grid place-items-center p-4 md:p-8">
      <div className="w-full max-w-3xl space-y-4">
        <div><Logo size={40} /><h1 className="text-2xl font-semibold mt-2">Welcome, {u.name.split(" ")[0]}. Let's set you up.</h1><p className="text-mute text-sm">A few questions about you and your work so your plan, emergency fund and budget fit your real life. Takes about 3 minutes.</p></div>
        <OnboardingClient name={u.name} />
      </div>
    </main>
  );
}
