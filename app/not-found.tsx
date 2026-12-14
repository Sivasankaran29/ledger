import Link from "next/link";
import { LogoMark } from "@/components/Logo";

export default function NotFound() {
  return (
    <main className="min-h-screen grid place-items-center p-6">
      <div className="glass p-8 max-w-md text-center space-y-4">
        <div className="flex justify-center"><LogoMark size={44} /></div>
        <h1 className="text-xl font-semibold">Page not found</h1>
        <p className="text-sm text-mute">That page doesn't exist or has moved.</p>
        <Link className="btn btn-primary" href="/">Back to Home</Link>
      </div>
    </main>
  );
}
