export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label="Ledger logo">
      <defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#00c896" /><stop offset="1" stopColor="#5367ff" /></linearGradient></defs>
      <rect width="64" height="64" rx="16" fill="url(#lg)" />
      <path d="M19 14v30h26" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" opacity=".95" />
      <path d="M27 38l8-9 6 5 9-13" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="50" cy="21" r="4" fill="#fff" />
    </svg>
  );
}
export default function Logo({ size = 32, text = true }: { size?: number; text?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      {text && <span className="font-bold tracking-tight text-ink" style={{ fontSize: size * 0.62 }}>Ledger</span>}
    </span>
  );
}
