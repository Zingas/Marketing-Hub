import "server-only";
import { query, transaction, type Run } from "./db";
import { dbTable } from "./db-tables";
import { normalizeRow, type Tab } from "./tabs";
import { StaleRow } from "./write-error";

// Reads and saves the hub's records in the database. lib/sheet-write.ts and the readers in
// lib/settings.ts and lib/records.ts use this once the records have moved (lib/records-home.ts).

export interface Row {
  /** The sheet's row number (2 is the first data row), or the database's row_id. */
  row: number;
  values: string[];
  /** Goes up each time the row is saved. Only in the database. */
  version?: number;
}

const quoted = (columns: string[]) => columns.map((c) => `"${c}"`).join(", ");

/** Every row of each tab, all from the same moment, in one trip to the database. */
export async function dbTabs(tabs: readonly Tab[], run: Run = query): Promise<string[][][]> {
  const lists = tabs.map((tab) => {
    const { name, columns } = dbTable(tab);
    return `(SELECT coalesce(json_agg(json_build_array(${quoted(columns)}) ORDER BY row_id), '[]') FROM ${name})`;
  });
  const [{ tabs: rows }] = await run<{ tabs: string[][][] }>(`SELECT json_build_array(${lists.join(", ")}) AS tabs`);
  return rows;
}

export async function dbRows(tab: Tab): Promise<Row[]> {
  const { name, columns } = dbTable(tab);
  const rows = await query<{ row_id: number; version: number; cells: string[] }>(`SELECT row_id, version, json_build_array(${quoted(columns)}) AS cells FROM ${name} ORDER BY row_id`);
  return rows.map((r) => ({ row: r.row_id, version: r.version, values: r.cells }));
}

/** Postgres won't take more than 65,535 values in one statement. */
const AT_ONCE = 1_000;

export async function dbAppend(tab: Tab, rows: string[][], run?: Run) {
  if (!run) return rows.length > AT_ONCE ? transaction((r) => insert(tab, rows, r)) : insert(tab, rows, query);
  return insert(tab, rows, run);
}

async function insert(tab: Tab, rows: string[][], run: Run) {
  const { name, columns } = dbTable(tab);
  for (let at = 0; at < rows.length; at += AT_ONCE) {
    const some = rows.slice(at, at + AT_ONCE).map((r) => normalizeRow(tab, r));
    const places = some.map((_, i) => `(${columns.map((_, j) => `$${i * columns.length + j + 1}`).join(", ")})`);
    await run(`INSERT INTO ${name} (${quoted(columns)}) VALUES ${places.join(", ")}`, some.flat()).catch(sameThing);
  }
}

/** Two people added the same person, location or record at the same moment. */
function sameThing(error: unknown): never {
  if ((error as { code?: string }).code === "23505") throw new StaleRow("Someone else just saved the same thing. Reload the page to see it.");
  throw error;
}

/** Changes rows as they were when they were read. If any has been saved since, none of them change. */
export async function dbUpdate(tab: Tab, changes: { row: Row; values: string[] }[]) {
  const { name, columns } = dbTable(tab);
  const sets = columns.map((c, i) => `"${c}" = $${i + 3}`).join(", ");
  await transaction(async (run) => {
    for (const { row, values } of changes) {
      const done = await run(`UPDATE ${name} SET ${sets}, version = version + 1, updated_at = now() WHERE row_id = $1 AND version = $2 RETURNING row_id`, [
        row.row,
        row.version ?? null, // A row read from the sheet just before the move matches nothing.
        ...normalizeRow(tab, values),
      ]).catch(sameThing);
      if (!done.length) throw new StaleRow();
    }
  });
}

export async function dbDelete(tab: Tab, row: Row) {
  const done = await query(`DELETE FROM ${dbTable(tab).name} WHERE row_id = $1 AND version = $2 RETURNING row_id`, [row.row, row.version ?? null]);
  if (!done.length) throw new StaleRow();
}
