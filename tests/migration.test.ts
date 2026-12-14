import { describe, it, expect } from "vitest";
import { createClient } from "@libsql/client";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "@/lib/db";

describe("migration keeps existing users and data", () => {
  it("adds scheme_code without touching any existing row, and is idempotent", async () => {
    const dir = mkdtempSync(join(tmpdir(), "ledger-mig-"));
    const c = createClient({ url: "file:" + join(dir, "old.db").replace(/\\/g, "/") });
    // the OLD schema, exactly as deployed before this change
    await c.execute("CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, name TEXT, password_hash TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)");
    await c.execute("CREATE TABLE sips (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT NOT NULL, amount REAL NOT NULL, day INTEGER DEFAULT 5, start_date TEXT NOT NULL, invested REAL DEFAULT 0, current_value REAL DEFAULT 0)");
    await c.execute({ sql: "INSERT INTO users (email,name,password_hash) VALUES (?,?,?)", args: ["real.user@example.com", "Real User", "salt:hash"] });
    await c.execute({ sql: "INSERT INTO sips (user_id,name,amount,day,start_date,invested,current_value) VALUES (?,?,?,?,?,?,?)", args: [1, "My old SIP", 5000, 7, "2025-01-07", 60000, 66000] });

    await migrate(c);
    await migrate(c); // second run must be a harmless no-op

    const u = (await c.execute("SELECT email,name,password_hash FROM users")).rows;
    expect(u).toHaveLength(1);
    expect(u[0]).toMatchObject({ email: "real.user@example.com", name: "Real User", password_hash: "salt:hash" });
    const s = (await c.execute("SELECT * FROM sips")).rows;
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ name: "My old SIP", amount: 5000, day: 7, start_date: "2025-01-07", invested: 60000, current_value: 66000, scheme_code: null });
    const cols = (await c.execute("PRAGMA table_info(sips)")).rows.map((r: any) => r.name);
    expect(cols.filter((n) => n === "scheme_code")).toHaveLength(1);
  });
});
