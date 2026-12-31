import "server-only";
import { config, isDemo } from "./config";
import { demoTab } from "./demo-sheet";
import { dbAppend, dbDelete, dbRows, dbUpdate, type Row } from "./db-store";
import { googleJson } from "./google";
import { invalidateRecords } from "./records-cache";
import { recordsHome } from "./records-home";
import { ensureRecordsSheet, RecordsNotPrivate } from "./records-sheet";
import { invalidateSettings } from "./settings";
import { normalizeRow, rowRef, type Tab } from "./tabs";
import { checkNotViewing } from "./view-as";
import { SheetWriteError, StaleRow } from "./write-error";

// Saves the hub's records. Once HQ has moved them to the database (lib/records-home.ts) they're
// saved there. Until then most are kept in the settings sheet, which the service account needs
// Editor access to, and private ones have a sheet of their own (lib/records-sheet.ts).
// In demo mode they're all kept in memory.

export { SheetWriteError, StaleRow, type Row };

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const JSON_HEADERS = { "Content-Type": "application/json; charset=UTF-8" };

async function sheetId(tab: Tab): Promise<string> {
  if (tab.private) {
    try {
      return await ensureRecordsSheet();
    } catch (error) {
      if (error instanceof RecordsNotPrivate) throw new SheetWriteError(error.message);
      throw error;
    }
  }
  if (!config.settingsSheetId) throw new SheetWriteError("HUB_SETTINGS_SHEET_ID is not set.");
  return config.settingsSheetId;
}

function changed(tab: Tab) {
  if (tab.private) invalidateRecords();
  else invalidateSettings();
}

const range = (tab: Tab, a1: string) => `'${tab.title.replace(/'/g, "''")}'!${a1}`;
const lastColumn = (tab: Tab) => String.fromCharCode(64 + tab.headers.length);
const rowRange = (tab: Tab, row: number) => range(tab, `A${row}:${lastColumn(tab)}${row}`);

async function call<T>(tab: Tab, path: string, body?: unknown, method = "POST"): Promise<T> {
  const init = body === undefined ? {} : { method, headers: JSON_HEADERS, body: JSON.stringify(body) };
  const id = await sheetId(tab);
  try {
    return await googleJson<T>(`${SHEETS}/${id}${path}`, init, "write");
  } catch (error) {
    ready.clear();
    const text = String(error);
    if (text.includes("Google API 403 ")) {
      throw new SheetWriteError("The hub can't save because it can't edit its Google Sheet. Share the sheet with the service account as Editor (README → Setup).");
    }
    if (text.includes("Google API 429 ")) throw new SheetWriteError("Google is asking the hub to slow down. Wait a minute and try again.");
    throw error;
  }
}

/** Tabs this copy of the hub has already checked, with their numeric ids. */
const ready = new Map<string, number>();

/** The tab's numeric id. Makes the tab, or adds columns the hub needs, if they aren't there yet. */
export async function ensureTab(tab: Tab): Promise<number> {
  const known = ready.get(tab.title);
  if (known !== undefined) return known;

  const look = async () => {
    const meta = await call<{ sheets: { properties: { sheetId: number; title: string; gridProperties: { columnCount: number } } }[] }>(
      tab,
      "?fields=sheets.properties(sheetId,title,gridProperties.columnCount)",
    );
    return meta.sheets.find((s) => s.properties.title === tab.title)?.properties;
  };
  const found = await look();
  let id: number;
  if (!found) {
    const added = await call<{ replies: { addSheet: { properties: { sheetId: number } } }[] }>(tab, ":batchUpdate", {
      requests: [{ addSheet: { properties: { title: tab.title, gridProperties: { frozenRowCount: 1 } } } }],
    }).catch((error) => {
      // Another copy of the hub made it a moment ago.
      if (/already exists/i.test(String(error))) return null;
      throw error;
    });
    id = added ? added.replies[0].addSheet.properties.sheetId : (await look())!.sheetId;
  } else {
    id = found.sheetId;
    const missing = tab.headers.length - found.gridProperties.columnCount;
    if (missing > 0) await call(tab, ":batchUpdate", { requests: [{ appendDimension: { sheetId: id, dimension: "COLUMNS", length: missing } }] });
  }

  const header = range(tab, `A1:${lastColumn(tab)}1`);
  const current = await call<{ values?: string[][] }>(tab, `/values/${encodeURIComponent(header)}`);
  const cells = normalizeRow(tab, current.values?.[0] ?? []);
  if (cells.some((c) => !c)) {
    await call(tab, `/values/${encodeURIComponent(header)}?valueInputOption=RAW`, { values: [cells.map((c, i) => c || tab.headers[i])] }, "PUT");
  }
  ready.set(tab.title, id);
  return id;
}

/** Whether to save to the database. Asked before every save, so none slips into the sheets while they're being moved. */
async function inDatabase(): Promise<boolean> {
  const home = await recordsHome();
  if (home === "moving") throw new SheetWriteError("The hub is moving its records to the database, so nothing can be saved for a minute. Try again shortly.");
  return home === "database";
}

/** Every data row of a tab, read fresh. */
export async function readRows(tab: Tab): Promise<Row[]> {
  let rows: string[][];
  if (isDemo) {
    rows = demoTab(tab);
  } else if ((await recordsHome()) === "database") {
    return dbRows(tab);
  } else {
    await ensureTab(tab);
    const data = await call<{ values?: string[][] }>(tab, `/values/${encodeURIComponent(range(tab, `A2:${lastColumn(tab)}`))}`);
    rows = data.values ?? [];
  }
  return rows.map((values, i) => ({ row: i + 2, values: normalizeRow(tab, values) }));
}

export async function appendRows(tab: Tab, rows: string[][]) {
  if (!rows.length) return;
  await checkNotViewing();
  const values = rows.map((r) => normalizeRow(tab, r));
  if (isDemo) {
    demoTab(tab).push(...values);
  } else if (await inDatabase()) {
    await dbAppend(tab, values);
  } else {
    await ensureTab(tab);
    await call(tab, `/values/${encodeURIComponent(range(tab, `A1:${lastColumn(tab)}1`))}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, { values });
  }
  changed(tab);
}

export function appendRow(tab: Tab, values: string[]) {
  return appendRows(tab, [values]);
}

/** Rewrites several rows, as readRows gave them, in one request, so they all change or none do. */
export async function updateRows(tab: Tab, changes: { row: Row; values: string[] }[]) {
  if (!changes.length) return;
  await checkNotViewing();
  if (isDemo) {
    for (const c of changes) demoTab(tab)[c.row.row - 2] = normalizeRow(tab, c.values);
  } else if (await inDatabase()) {
    await dbUpdate(tab, changes);
  } else {
    await call(tab, "/values:batchUpdate", {
      valueInputOption: "RAW",
      data: changes.map((c) => ({ range: rowRange(tab, c.row.row), values: [normalizeRow(tab, c.values)] })),
    });
  }
  changed(tab);
}

export function updateRow(tab: Tab, row: Row, values: string[]) {
  return updateRows(tab, [{ row, values }]);
}

export async function deleteRow(tab: Tab, { row, ...rest }: Row) {
  await checkNotViewing();
  if (isDemo) {
    demoTab(tab).splice(row - 2, 1);
  } else if (await inDatabase()) {
    await dbDelete(tab, { row, ...rest });
  } else {
    const id = await ensureTab(tab);
    await call(tab, ":batchUpdate", { requests: [{ deleteDimension: { range: { sheetId: id, dimension: "ROWS", startIndex: row - 1, endIndex: row } } }] });
  }
  changed(tab);
}

/**
 * Removes a private record. In a sheet its row is emptied, not taken out, so the rows below
 * don't move while someone else is saving to one of them.
 */
export async function clearRow(tab: Tab, row: Row) {
  if (!isDemo && (await inDatabase())) return deleteRow(tab, row);
  return updateRow(tab, row, ["", "Removed"]);
}

// ---- Editing a record the person has open ------------------------------------------

export function findRow(tab: Tab, rows: Row[], ref: string): Row {
  const found = rows.find((r) => rowRef(tab, r.values) === ref);
  if (!found) throw new StaleRow();
  return found;
}

/** Adds a record, or replaces the one `ref` names. */
export async function saveRecord(tab: Tab, ref: string, values: string[]) {
  if (!ref) return appendRow(tab, values);
  await updateRow(tab, findRow(tab, await readRows(tab), ref), values);
}

export async function removeRecord(tab: Tab, ref: string) {
  await deleteRow(tab, findRow(tab, await readRows(tab), ref));
}

/** Trades two records' places, for moving something up or down a list. */
export async function swapRecords(tab: Tab, a: string, b: string) {
  const rows = await readRows(tab);
  const [x, y] = [findRow(tab, rows, a), findRow(tab, rows, b)];
  await updateRows(tab, [
    { row: x, values: y.values },
    { row: y, values: x.values },
  ]);
}
