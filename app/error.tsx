"use client";
import { LogoMark } from "@/components/Logo";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="min-h-screen grid place-items-center p-6">
      <div className="glass p-8 max-w-md text-center space-y-4">
        <div className="flex justify-center"><LogoMark size={44} /></div>
        <h1 className="text-xl font-semibold">Something went wrong</h1>
        <p className="text-sm text-mute">That didn't load. Your data is safe. Try again, and if it keeps happening, sign out and back in.</p>
        <div className="flex gap-3 justify-center"><button className="btn btn-primary" onClick={reset}>Try again</button><a className="btn" href="/">Go home</a></div>
      </div>
    </main>
  );
}
