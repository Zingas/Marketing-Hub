import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { Pool, type PoolClient } from "pg";
import { config, isDemo } from "./config";
import { ALL_TABS, dbTable } from "./db-tables";

// The connection to the hub's Postgres database, and the tables in it.

export const databaseConnected = () => !isDemo && Boolean(config.databaseUrl);

type Params = readonly unknown[];
export type Run = <T>(sql: string, params?: Params) => Promise<T[]>;

// Next bundles pages and actions separately, so the pool hangs off globalThis to be shared.
const store = globalThis as typeof globalThis & { __hubPool?: Pool };

function pool(): Pool {
  if (!store.__hubPool) {
    store.__hubPool = new Pool({ connectionString: config.databaseUrl, max: 5, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 10_000, query_timeout: 20_000 });
    // A connection the database closed while it sat unused. The pool replaces it.
    store.__hubPool.on("error", (error) => console.error("Database connection dropped:", error.message));
    // Closes unused connections before Vercel pauses this copy of the hub.
    attachDatabasePool(store.__hubPool);
  }
  return store.__hubPool;
}

const runOn = (client: Pool | PoolClient): Run => async <T>(sql: string, params: Params = []) => (await client.query(sql, [...params])).rows as T[];

/** Runs several statements so they all happen or none do. */
async function inTransaction<T>(work: (run: Run) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  let broken: Error | undefined;
  try {
    await client.query("BEGIN");
    const result = await work(runOn(client));
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch((e: Error) => (broken = e));
    throw error;
  } finally {
    client.release(broken);
  }
}

export const query: Run = async (sql, params) => {
  await ensureSchema();
  return runOn(pool())(sql, params);
};

export async function transaction<T>(work: (run: Run) => Promise<T>): Promise<T> {
  await ensureSchema();
  return inTransaction(work);
}

const missingColumns = async (run: Run) => {
  const rows = await run<{ at: string }>("SELECT table_name || '.' || column_name AS at FROM information_schema.columns WHERE table_schema = 'hub'");
  const there = new Set(rows.map((r) => r.at));
  return [...ALL_TABS.map(dbTable).flatMap((t) => t.columns.map((c) => `${t.title}.${c}`)), "state.home", "visits.email"].filter((c) => !there.has(c));
};

/** Makes any table or column that isn't there yet. It only ever adds, so an older copy of the hub keeps working beside a newer one. */
async function makeSchema() {
  if (!(await missingColumns(runOn(pool()))).length) return;
  await inTransaction(async (run) => {
    // Copies of the hub that start together take turns.
    await run("SELECT pg_advisory_xact_lock(hashtext('hub schema'))");
    if (!(await missingColumns(run)).length) return;
    await run("CREATE SCHEMA IF NOT EXISTS hub");
    // One row that says where the hub's records live (see lib/records-home.ts).
    await run(`CREATE TABLE IF NOT EXISTS hub.state (
      one boolean PRIMARY KEY DEFAULT true CHECK (one),
      home text NOT NULL CHECK (home IN ('sheets', 'moving', 'database')),
      since timestamptz NOT NULL DEFAULT now(),
      by_whom text NOT NULL DEFAULT '',
      token text NOT NULL DEFAULT ''
    )`);
    // Who has been in the hub, one row per person per day (see lib/visits.ts).
    await run(`CREATE TABLE IF NOT EXISTS hub.visits (
      email text NOT NULL,
      day date NOT NULL,
      first_at timestamptz NOT NULL,
      last_at timestamptz NOT NULL,
      signed_in_at timestamptz,
      PRIMARY KEY (email, day)
    )`);
    for (const t of ALL_TABS.map(dbTable)) {
      await run(`CREATE TABLE IF NOT EXISTS ${t.name} (
        row_id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        version integer NOT NULL DEFAULT 1,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
      await run(`ALTER TABLE ${t.name} ${t.columns.map((c) => `ADD COLUMN IF NOT EXISTS "${c}" text NOT NULL DEFAULT ''`).join(", ")}`);
      if (t.unique) {
        const { column, ignoreCase } = t.unique;
        await run(`CREATE UNIQUE INDEX IF NOT EXISTS "${t.title}_unique" ON ${t.name} (${ignoreCase ? `lower("${column}")` : `"${column}"`}) WHERE "${column}" <> ''`);
      }
    }
  });
}

let schema: Promise<void> | null = null;

/** Checked once by each copy of the hub. */
export function ensureSchema(): Promise<void> {
  schema ??= makeSchema().catch((error) => {
    schema = null;
    throw error;
  });
  return schema;
}
