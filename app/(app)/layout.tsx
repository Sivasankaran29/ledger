import { redirect } from "next/navigation";
import { currentUser, loadProfile } from "@/lib/auth";
import Nav from "@/components/Nav";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const u = await currentUser();
  if (!u) redirect("/login");
  const p = await loadProfile(u.id);
  if (!p?.onboarded) redirect("/onboarding");
  return (
    <div className="min-h-screen md:flex">
      <Nav name={u.name} />
      <main className="flex-1 p-4 md:p-8 pb-24 md:pb-8 max-w-6xl w-full mx-auto">{children}</main>
    </div>
  );
}
