import { q } from "@/lib/db";
import { LogoMark } from "@/components/Logo";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string; r?: string }> }) {
  const { t = "", r } = await searchParams;
  const valid = /^[0-9a-f]{48}$/.test(t);
  const rows = valid ? await q<any>("SELECT c.date, c.status, s.name, s.amount FROM sip_checks c JOIN sips s ON s.id = c.sip_id WHERE c.token = ?", [t]) : [];
  const row = rows[0];
  return (
    <main className="min-h-screen grid place-items-center p-6">
      <div className="glass p-8 w-full max-w-md space-y-4 text-center">
        <div className="flex justify-center"><LogoMark size={44} /></div>
        {!row ? <><h1 className="text-xl font-semibold">Link not valid</h1><p className="text-mute text-sm">This confirmation link is invalid or has expired.</p></> : (
          <>
            <h1 className="text-xl font-semibold">Did you do your SIP?</h1>
            <p className="text-mute text-sm">{row.name}: ₹{Number(row.amount).toLocaleString("en-IN")} on {row.date}</p>
            {(r === "done" || r === "skipped") && <p role="status" className="text-brand font-medium">{r === "done" ? "Thanks. Marked as done." : "Noted. Marked as not done."}</p>}
            <p className="text-xs text-mute">Current status: {row.status === "asked" ? "not answered yet" : row.status}</p>
            <form method="post" action="/api/sip-confirm" className="flex gap-3 justify-center">
              <input type="hidden" name="t" value={t} />
              <button name="a" value="done" className="btn btn-primary">Yes, done</button>
              <button name="a" value="skipped" className="btn">Not yet</button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
