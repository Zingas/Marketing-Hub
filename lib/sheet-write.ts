import "server-only";
import { config, isDemo } from "./config";
import { googleJson } from "./google";
import { invalidateSettings } from "./settings";

// Writes to the settings sheet, for the admin Locations pages. The service account needs
// Editor access to the sheet for these (Viewer is enough for everything else).

const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const JSON_HEADERS = { "Content-Type": "application/json; charset=UTF-8" };

export interface Tab {
  title: string;
  headers: readonly string[];
}

export class SheetWriteError extends Error {}

function sheetId() {
  if (isDemo) throw new SheetWriteError("Changes can't be saved in demo mode. Connect the settings sheet first (see README).");
  if (!config.settingsSheetId) throw new SheetWriteError("HUB_SETTINGS_SHEET_ID is not set.");
  return config.settingsSheetId;
}

const range = (tab: Tab, a1: string) => encodeURIComponent(`'${tab.title.replace(/'/g, "''")}'!${a1}`);
const lastColumn = (tab: Tab) => String.fromCharCode(64 + tab.headers.length);

async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
  try {
    return await googleJson<T>(url, init, "write");
  } catch (error) {
    const text = String(error);
    if (text.includes(" 403 ")) {
      throw new SheetWriteError("The hub can't edit the settings sheet. Share the sheet with the service account as Editor (README → Setup).");
    }
    throw error;
  }
}

/** The tab's numeric id, creating the tab with its header row if it isn't there yet. */
async function ensureTab(tab: Tab): Promise<number> {
  const id = sheetId();
  const meta = await call<{ sheets: { properties: { sheetId: number; title: string } }[] }>(`${SHEETS}/${id}?fields=sheets.properties(sheetId,title)`);
  const found = meta.sheets.find((s) => s.properties.title === tab.title);
  if (found) return found.properties.sheetId;
  const added = await call<{ replies: { addSheet: { properties: { sheetId: number } } }[] }>(`${SHEETS}/${id}:batchUpdate`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ requests: [{ addSheet: { properties: { title: tab.title } } }] }),
  });
  await call(`${SHEETS}/${id}/values/${range(tab, "A1")}?valueInputOption=RAW`, {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify({ values: [tab.headers] }),
  });
  return added.replies[0].addSheet.properties.sheetId;
}

/** Every data row of a tab, read fresh. `row` is the sheet row number (2 is the first data row). */
export async function readRows(tab: Tab): Promise<{ row: number; values: string[] }[]> {
  await ensureTab(tab);
  const data = await call<{ values?: string[][] }>(`${SHEETS}/${sheetId()}/values/${range(tab, `A2:${lastColumn(tab)}`)}`);
  return (data.values ?? []).map((values, i) => ({ row: i + 2, values: values.map((v) => (v ?? "").trim()) }));
}

export async function appendRow(tab: Tab, values: string[]) {
  await ensureTab(tab);
  await call(`${SHEETS}/${sheetId()}/values/${range(tab, "A1")}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ values: [values] }),
  });
  invalidateSettings();
}

export async function updateRow(tab: Tab, row: number, values: string[]) {
  await call(`${SHEETS}/${sheetId()}/values/${range(tab, `A${row}:${lastColumn(tab)}${row}`)}?valueInputOption=RAW`, {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify({ values: [values] }),
  });
  invalidateSettings();
}

export async function deleteRow(tab: Tab, row: number) {
  const tabId = await ensureTab(tab);
  await call(`${SHEETS}/${sheetId()}:batchUpdate`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ requests: [{ deleteDimension: { range: { sheetId: tabId, dimension: "ROWS", startIndex: row - 1, endIndex: row } } }] }),
  });
  invalidateSettings();
}
