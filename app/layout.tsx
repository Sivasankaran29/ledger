import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: { default: "Ledger: your personal money adviser", template: "%s · Ledger" },
  description: "Track spending, plan goals and SIPs, and get a financial plan built around your life.",
  applicationName: "Ledger",
  appleWebApp: { capable: true, title: "Ledger", statusBarStyle: "default" },
  icons: { icon: [{ url: "/logo.svg", type: "image/svg+xml" }], apple: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
};
export const viewport: Viewport = { themeColor: "#00a97f", width: "device-width", initialScale: 1 };

const themeScript = `try{if(localStorage.getItem('theme')==='dark')document.documentElement.classList.add('dark')}catch(e){}`;

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>{children}</body>
    </html>
  );
}
