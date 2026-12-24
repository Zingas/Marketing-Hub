import "server-only";
import { config, isDemo } from "./config";
import { databaseConnected } from "./db";
import { googleFetch, googleJson } from "./google";

// Finds the private Google Sheet that holds budgets, partners, requests and emails. It isn't
// the settings sheet: that one sits in the library's Drive folder, which more people can open.
// The hub makes this one itself, in the uploads Shared Drive, the first time it saves something.

const API = "https://www.googleapis.com/drive/v3/files";
const SHEET = "application/vnd.google-apps.spreadsheet";
const NAME = "_Hub Records";
const RECHECK_MS = 10 * 60 * 1000;
const MISSING_MS = 30 * 1000;

export class RecordsNotPrivate extends Error {}

export function recordsEnabled() {
  return isDemo || databaseConnected() || Boolean(config.recordsSheetId || config.uploadsFolderId);
}

let known: { at: number; id: string | null } | null = null;

/** Looks for the sheet again next time, in case another copy of the hub just made it. */
export function forgetRecordsSheet() {
  known = null;
}

async function lookUp(): Promise<string | null> {
  const q = `'${config.uploadsFolderId}' in parents and name = '${NAME}' and mimeType = '${SHEET}' and trashed = false`;
  const found = await googleJson<{ files: { id: string }[] }>(
    `${API}?q=${encodeURIComponent(q)}&fields=files(id)&orderBy=createdTime&supportsAllDrives=true&includeItemsFromAllDrives=true&corpora=allDrives`,
    {},
    "write",
  );
  return found.files[0]?.id ?? null;
}

/** Refuses to use a sheet that anyone with the link, or the whole company, could open. */
async function checkPrivate(id: string) {
  const { permissions } = await googleJson<{ permissions: { type: string }[] }>(
    `${API}/${id}/permissions?supportsAllDrives=true&fields=permissions(type)&pageSize=100`,
    {},
    "write",
  );
  if (permissions.some((p) => p.type === "anyone" || p.type === "domain")) {
    throw new RecordsNotPrivate("The hub's private records sheet is shared with a link. Open it in Google Drive, set General access to Restricted, then reload this page.");
  }
}

/** The sheet's id, or null if it hasn't been made yet. */
export async function findRecordsSheet(): Promise<string | null> {
  if (known && Date.now() - known.at < (known.id ? RECHECK_MS : MISSING_MS)) return known.id;
  const id = config.recordsSheetId || (config.uploadsFolderId ? await lookUp() : null);
  if (id) await checkPrivate(id);
  known = { at: Date.now(), id };
  return id;
}

let making: Promise<string> | null = null;

/** The sheet's id, making the sheet if needed. */
export async function ensureRecordsSheet(): Promise<string> {
  const id = await findRecordsSheet();
  if (id) return id;
  if (!config.uploadsFolderId) throw new Error("Set HUB_UPLOADS_FOLDER_ID (or HUB_RECORDS_SHEET_ID) to save this.");
  making ??= make().finally(() => (making = null));
  return making;
}

async function make(): Promise<string> {
  const created = await googleJson<{ id: string }>(
    `${API}?supportsAllDrives=true&fields=id`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify({ name: NAME, mimeType: SHEET, parents: [config.uploadsFolderId] }),
    },
    "write",
  );
  // Two copies of the hub can get here at once. Both keep the older sheet.
  const first = (await lookUp()) ?? created.id;
  if (first !== created.id) {
    await googleFetch(
      `${API}/${created.id}?supportsAllDrives=true`,
      { method: "PATCH", headers: { "Content-Type": "application/json; charset=UTF-8" }, body: JSON.stringify({ trashed: true }) },
      "write",
    );
  }
  await checkPrivate(first);
  known = { at: Date.now(), id: first };
  return first;
}
