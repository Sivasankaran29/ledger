"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Receipt, PiggyBank, Target, TrendingUp, Sparkles, Send, Settings, Wallet, Flag, MessageCircleQuestion, Grid2x2 } from "lucide-react";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";

const SIDE = [
  { href: "/", label: "Home", icon: Home },
  { href: "/goals", label: "Goals", icon: Flag },
  { href: "/transactions", label: "Spending", icon: Receipt },
  { href: "/budget", label: "Budget", icon: Wallet },
  { href: "/savings", label: "Savings", icon: PiggyBank },
  { href: "/sips", label: "SIPs", icon: Target },
  { href: "/invest", label: "Invest", icon: TrendingUp },
  { href: "/advisor", label: "Advisor", icon: Sparkles },
  { href: "/interview", label: "Your profile Q&A", icon: MessageCircleQuestion },
  { href: "/pay", label: "Pay", icon: Send },
  { href: "/settings", label: "Settings", icon: Settings },
];
const TABS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/goals", label: "Goals", icon: Flag },
  { href: "/invest", label: "Invest", icon: TrendingUp },
  { href: "/pay", label: "Pay", icon: Send },
  { href: "/more", label: "More", icon: Grid2x2 },
];
const MORE_GROUP = ["/more", "/transactions", "/budget", "/savings", "/sips", "/advisor", "/interview", "/settings"];

export default function Nav({ name }: { name: string }) {
  const path = usePathname();
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  const tabActive = (h: string) => (h === "/more" ? MORE_GROUP.some((g) => path.startsWith(g)) : active(h));
  return (
    <>
      <aside className="hidden md:flex w-64 shrink-0 flex-col gap-1 p-4 border-r border-line bg-panel sticky top-0 h-screen">
        <div className="px-2 py-3"><Logo size={34} /></div>
        {SIDE.map(({ href, label, icon: I }) => (
          <Link key={href} href={href} className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${active(href) ? "bg-brand/10 text-brand" : "text-mute hover:text-ink hover:bg-panel2"}`}>
            <I size={18} />{label}
          </Link>
        ))}
        <div className="mt-auto flex items-center justify-between gap-2 px-2 pt-3 border-t border-line">
          <div className="flex items-center gap-2 min-w-0"><span className="w-8 h-8 rounded-full grid place-items-center text-xs font-bold bg-brand2/15 text-brand2">{name.slice(0, 1).toUpperCase()}</span><span className="text-xs text-mute truncate">{name}</span></div>
          <ThemeToggle compact />
        </div>
      </aside>
      <nav aria-label="Main" className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-panel border-t border-line flex pb-[env(safe-area-inset-bottom)]">
        {TABS.map(({ href, label, icon: I }) => (
          <Link key={href} href={href} className={`flex-1 flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium ${tabActive(href) ? "text-brand" : "text-mute"}`}>
            <I size={21} strokeWidth={tabActive(href) ? 2.4 : 1.8} />{label}
          </Link>
        ))}
      </nav>
    </>
  );
}
