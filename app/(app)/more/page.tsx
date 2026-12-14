import Link from "next/link";
import { Receipt, Wallet, PiggyBank, Target, Sparkles, MessageCircleQuestion, Settings } from "lucide-react";
import ThemeToggle from "@/components/ThemeToggle";

const ITEMS = [
  { href: "/transactions", label: "Spending", sub: "Import and review", icon: Receipt },
  { href: "/budget", label: "Budget", sub: "Monthly limits", icon: Wallet },
  { href: "/savings", label: "Savings", sub: "Emergency fund, insurance", icon: PiggyBank },
  { href: "/sips", label: "SIPs", sub: "Returns so far", icon: Target },
  { href: "/advisor", label: "Advisor", sub: "Ask anything", icon: Sparkles },
  { href: "/interview", label: "Profile Q&A", sub: "Better advice", icon: MessageCircleQuestion },
  { href: "/settings", label: "Settings", sub: "Reminders, data, security", icon: Settings },
];
export default function More() {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold">More</h1>
      <div className="grid grid-cols-2 gap-3">
        {ITEMS.map(({ href, label, sub, icon: I }) => (
          <Link key={href} href={href} className="glass p-4 flex flex-col gap-2 hover:border-brand2 transition">
            <span className="w-10 h-10 rounded-xl grid place-items-center bg-brand2/10 text-brand2"><I size={20} /></span>
            <b className="text-sm">{label}</b><span className="text-xs text-mute">{sub}</span>
          </Link>
        ))}
      </div>
      <ThemeToggle />
    </div>
  );
}
