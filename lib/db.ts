import { createClient, type Client } from "@libsql/client";

let client: Client | null = null;
let ready: Promise<void> | null = null;

export function db(): Client {
  if (!client) {
    client = createClient({
      url: process.env.TURSO_DATABASE_URL || "file:ledger.db",
      authToken: process.env.TURSO_AUTH_TOKEN || undefined,
    });
  }
  return client;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, name TEXT, password_hash TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS profiles (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, onboarded INTEGER DEFAULT 0, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS transactions (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, date TEXT NOT NULL, amount REAL NOT NULL, type TEXT NOT NULL, category TEXT NOT NULL, merchant TEXT, note TEXT, method TEXT, hash TEXT, UNIQUE(user_id, hash))`,
  `CREATE INDEX IF NOT EXISTS idx_txn_user_date ON transactions(user_id, date)`,
  `CREATE TABLE IF NOT EXISTS budgets (user_id INTEGER NOT NULL, category TEXT NOT NULL, lim REAL NOT NULL, PRIMARY KEY(user_id, category))`,
  `CREATE TABLE IF NOT EXISTS goals (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT NOT NULL, target REAL NOT NULL, saved REAL DEFAULT 0, target_date TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS sips (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, name TEXT NOT NULL, amount REAL NOT NULL, day INTEGER DEFAULT 5, start_date TEXT NOT NULL, invested REAL DEFAULT 0, current_value REAL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS holdings (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, symbol TEXT NOT NULL, qty REAL NOT NULL, avg_price REAL NOT NULL, last_price REAL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS watchlist (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, symbol TEXT NOT NULL, rule TEXT NOT NULL, label TEXT)`,
  `CREATE TABLE IF NOT EXISTS payments (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, kind TEXT NOT NULL, payee TEXT NOT NULL, amount REAL NOT NULL, note TEXT, status TEXT DEFAULT 'pending', created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS user_keys (user_id INTEGER PRIMARY KEY, kem_ct TEXT NOT NULL, wrapped TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS fact_find (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS sip_checks (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, sip_id INTEGER NOT NULL, date TEXT NOT NULL, status TEXT DEFAULT 'asked', token TEXT UNIQUE NOT NULL, UNIQUE(sip_id, date))`,
  `CREATE TABLE IF NOT EXISTS wallets (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, kind TEXT NOT NULL, handle TEXT NOT NULL, label TEXT, cap REAL DEFAULT 0)`,
];

/** Additive migrations only: never drops or rewrites existing data. */
const MIGRATIONS: { table: string; column: string; ddl: string }[] = [
  { table: "sips", column: "scheme_code", ddl: "ALTER TABLE sips ADD COLUMN scheme_code TEXT" },
  { table: "goals", column: "kind", ddl: "ALTER TABLE goals ADD COLUMN kind TEXT DEFAULT 'one_time'" },
  { table: "goals", column: "priority", ddl: "ALTER TABLE goals ADD COLUMN priority INTEGER DEFAULT 2" },
  { table: "goals", column: "repeat_months", ddl: "ALTER TABLE goals ADD COLUMN repeat_months INTEGER DEFAULT 0" },
  { table: "holdings", column: "target_price", ddl: "ALTER TABLE holdings ADD COLUMN target_price REAL DEFAULT 0" },
  { table: "holdings", column: "stop_pct", ddl: "ALTER TABLE holdings ADD COLUMN stop_pct REAL DEFAULT 0" },
  { table: "holdings", column: "trail_pct", ddl: "ALTER TABLE holdings ADD COLUMN trail_pct REAL DEFAULT 0" },
  { table: "holdings", column: "buy_date", ddl: "ALTER TABLE holdings ADD COLUMN buy_date TEXT" },
  { table: "holdings", column: "peak_price", ddl: "ALTER TABLE holdings ADD COLUMN peak_price REAL DEFAULT 0" },
];

export async function migrate(c: Client) {
  for (const m of MIGRATIONS) {
    const cols = await c.execute(`PRAGMA table_info(${m.table})`);
    if (cols.rows.length === 0) continue; // table not created yet: nothing to migrate
    if (cols.rows.some((r: any) => r.name === m.column)) continue;
    try { await c.execute(m.ddl); }
    catch (e: any) { if (!/duplicate column/i.test(String(e?.message))) throw e; } // another instance won the race
  }
}

export async function ready_db() {
  if (!ready) {
    ready = (async () => {
      const c = db();
      for (const s of SCHEMA) await c.execute(s);
      await migrate(c);
    })();
  }
  return ready;
}

export async function q<T = any>(sql: string, args: any[] = []): Promise<T[]> {
  await ready_db();
  const r = await db().execute({ sql, args });
  return r.rows as unknown as T[];
}
export async function run(sql: string, args: any[] = []) {
  await ready_db();
  return db().execute({ sql, args });
}
