import { vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";

// A real Postgres to run the hub's own statements on. By default it's PGlite, which runs inside
// the test. Set TEST_DATABASE_URL to an empty database to use a server instead, where several
// connections really do overlap. The tests wipe its "hub" schema.

export const SERVER = process.env.TEST_DATABASE_URL ?? "";

const lite = SERVER ? null : new PGlite();
/** PGlite has one connection, so transactions take turns. */
let turn: Promise<unknown> = Promise.resolve();

/** Stands in for the parts of pg's Pool the hub uses. */
class LitePool {
  on() {}
  query = (sql: string, params?: unknown[]) => {
    const mine = turn.then(() => lite!.query(sql, params));
    turn = mine.catch(() => {});
    return mine;
  };
  connect = async () => {
    let release!: () => void;
    const before = turn;
    turn = new Promise<void>((r) => (release = r));
    await before;
    return { query: (sql: string, params?: unknown[]) => lite!.query(sql, params), release };
  };
}

export async function fakePg() {
  return SERVER ? await vi.importActual<typeof import("pg")>("pg") : { Pool: LitePool };
}

export async function sql<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]> {
  const { Pool } = (await fakePg()) as { Pool: new (o: object) => { query: (s: string, p?: unknown[]) => Promise<{ rows: T[] }>; end?: () => Promise<void> } };
  const pool = new Pool({ connectionString: SERVER, max: 1 });
  try {
    return (await pool.query(text, params)).rows;
  } finally {
    await pool.end?.();
  }
}
