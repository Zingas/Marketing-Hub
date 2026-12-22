import "server-only";
import { randomUUID } from "node:crypto";
import { isDemo } from "./config";
import { demoTab } from "./demo-sheet";
import { googleJson } from "./google";
import { invalidateRecords, recordsCache } from "./records-cache";
import { findRecordsSheet, recordsEnabled } from "./records-sheet";
import { appendRow, ensureTab, readRows, SheetWriteError, updateRow } from "./sheet-write";
import { TABLE_KEYS, TABLES, type Fields, type Rec, type Records, type Table, type TableKey } from "./tables";
import { normalizeRow, rowRef } from "./tabs";

// Reads and changes the hub's private records (see lib/tables.ts for what they are).

export { recordsEnabled };

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";

function toRecord<K extends TableKey>(key: K, row: string[]): Rec<K> {
  const table = TABLES[key] as Table;
  const cells = normalizeRow(table, row);
  return { ...Object.fromEntries(table.fields.map((f, i) => [f, cells[i]])), ref: rowRef(table, cells) } as Rec<K>;
}

const toRow = <K extends TableKey>(key: K, fields: Partial<Fields<K>>) => (TABLES[key] as Table).fields.map((f) => (fields as Record<string, string>)[f] ?? "");

const parse = <K extends TableKey>(key: K, rows: string[][]) => rows.map((r) => toRecord(key, r)).filter((r) => (r as unknown as { id: string }).id);

const empty = () => Object.fromEntries(TABLE_KEYS.map((k) => [k, []])) as unknown as Records;

const SHAPE_MS = 10 * 60 * 1000;
/** How many columns each tab has. Remembered only once every tab exists, since tabs never go away or shrink. */
let shape: { at: number; id: string; widths: Map<string, number> } | null = null;

async function tabWidths(id: string): Promise<Map<string, number>> {
  if (shape?.id === id && Date.now() - shape.at < SHAPE_MS) return shape.widths;
  const meta = await googleJson<{ sheets: { properties: { title: string; gridProperties: { columnCount: number } } }[] }>(
    `${SHEETS}/${id}?fields=sheets.properties(title,gridProperties.columnCount)`,
  );
  const widths = new Map(meta.sheets.map((s) => [s.properties.title, s.properties.gridProperties.columnCount]));
  if (TABLE_KEYS.every((k) => (widths.get(TABLES[k].title) ?? 0) >= TABLES[k].headers.length)) shape = { at: Date.now(), id, widths };
  return widths;
}

/** Makes the private sheet and every tab in it, so the first person to save something doesn't wait for it. */
export async function prepareRecords() {
  if (isDemo || !recordsEnabled()) return;
  for (const k of TABLE_KEYS) await ensureTab(TABLES[k]);
}

async function load(): Promise<Records> {
  const records = empty() as Record<TableKey, unknown>;
  if (isDemo) {
    for (const k of TABLE_KEYS) records[k] = parse(k, demoTab(TABLES[k]));
    return records as Records;
  }
  const id = await findRecordsSheet();
  if (!id) return records as Records;
  const widths = await tabWidths(id);
  const present = TABLE_KEYS.filter((k) => widths.has(TABLES[k].title));
  if (!present.length) return records as Records;
  const params = new URLSearchParams();
  for (const k of present) {
    const { title, headers } = TABLES[k] as Table;
    params.append("ranges", `'${title}'!A2:${String.fromCharCode(64 + Math.min(headers.length, widths.get(title)!))}`);
  }
  const data = await googleJson<{ valueRanges: { values?: string[][] }[] }>(`${SHEETS}/${id}/values:batchGet?${params}`);
  present.forEach((k, i) => (records[k] = parse(k, data.valueRanges[i].values ?? [])));
  return records as Records;
}

/**
 * Every private record. The hub runs as several copies, each with its own cache, so this is
 * kept only for a few seconds: something saved through one copy shows on the next page
 * whichever copy serves it.
 */
export async function getRecords(maxAgeMs = 3_000): Promise<Records> {
  if (isDemo) return load();
  if (!recordsEnabled()) return empty();
  if (recordsCache.copy && Date.now() - recordsCache.copy.at < maxAgeMs) return recordsCache.copy.records;
  if (recordsCache.loading) return recordsCache.loading;
  const mine = load().then(
    (records) => {
      // Skip caching if something was saved while this was loading.
      if (recordsCache.loading === mine) {
        recordsCache.copy = { at: Date.now(), records };
        recordsCache.loading = null;
      }
      return records;
    },
    (error) => {
      if (recordsCache.loading === mine) recordsCache.loading = null;
      throw error;
    },
  );
  recordsCache.loading = mine;
  return mine;
}

/** For pages that can do without the records, like the library: a Google hiccup doesn't take them down. */
export async function getRecordsOrEmpty(maxAgeMs?: number): Promise<Records> {
  return getRecords(maxAgeMs).catch((error) => {
    console.error("Private records unavailable:", error);
    return recordsCache.copy?.records ?? empty();
  });
}

export async function getRecordsFresh(): Promise<Records> {
  invalidateRecords();
  return getRecords();
}

const newId = () => randomUUID().replace(/-/g, "").slice(0, 12);

/** Adds a record and returns its id. */
export async function addRecord<K extends TableKey>(key: K, fields: Partial<Fields<K>>): Promise<string> {
  const id = (fields as { id?: string }).id || newId();
  await appendRow(TABLES[key], toRow(key, { ...fields, id }));
  return id;
}

/** The row holding a record. Removed records leave a row with no id, so an empty id never matches. */
const rowOf = async (key: TableKey, id: string) => (id ? (await readRows(TABLES[key])).find((r) => r.values[0] === id) : undefined);

const GONE = "Someone changed or removed this since you opened it. Reload the page to see the latest version.";

/**
 * Changes some fields of a record. With `ref`, the change is refused if someone else changed the
 * record since the person opened it.
 */
export async function changeRecord<K extends TableKey>(
  key: K,
  id: string,
  change: Partial<Fields<K>> | ((old: Rec<K>) => Partial<Fields<K>>),
  ref?: string,
): Promise<Rec<K>> {
  const row = await rowOf(key, id);
  const old = row ? toRecord(key, row.values) : null;
  if (!row || !old || (ref !== undefined && old.ref !== ref)) throw new SheetWriteError(GONE);
  const next = { ...old, ...(typeof change === "function" ? change(old) : change), id };
  const values = toRow(key, next);
  await updateRow(TABLES[key], row.row, values);
  return toRecord(key, values);
}

/** Changes the record with this id, or adds it if there isn't one. For records whose id means something, like a file's. */
export async function putRecord<K extends TableKey>(key: K, id: string, change: Partial<Fields<K>>): Promise<void> {
  const row = await rowOf(key, id);
  if (row) await updateRow(TABLES[key], row.row, toRow(key, { ...toRecord(key, row.values), ...change, id }));
  else await appendRow(TABLES[key], toRow(key, { ...change, id } as Partial<Fields<K>>));
}

/**
 * Removes a record. Its row is emptied, not taken out, so the rows below don't move while
 * someone else is saving to one of them. `allowed` gets a last look at it, for checks like
 * "is it this person's location?".
 */
export async function dropRecord<K extends TableKey>(key: K, id: string, allowed: (old: Rec<K>) => boolean = () => true): Promise<Rec<K>> {
  const row = await rowOf(key, id);
  const old = row ? toRecord(key, row.values) : null;
  if (!row || !old || !allowed(old)) throw new SheetWriteError(GONE);
  await updateRow(TABLES[key], row.row, ["", "Removed"]);
  return old;
}

export { SheetWriteError };
