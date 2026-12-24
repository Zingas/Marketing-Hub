import "server-only";
import { randomUUID } from "node:crypto";
import { isDemo } from "./config";
import { databaseConnected, query, transaction } from "./db";
import { dbAppend, dbTabs } from "./db-store";
import { ALL_TABS, dbTable } from "./db-tables";
import { invalidateRecords } from "./records-cache";
import { MOVE_MINUTES } from "./records-home";
import { recordsSheetRows } from "./records";
import { forgetRecordsSheet, RecordsNotPrivate } from "./records-sheet";
import { invalidateSettings, settingsSheetRows } from "./settings";
import { TABLES, type TableKey } from "./tables";
import { normalizeRow, TABS, type TabKey } from "./tabs";
import { SheetWriteError } from "./write-error";

// Moves every record from the two Google Sheets to the database, once. The sheets are only read,
// so they stay as they were. If anything doesn't match, the hub stays on the sheets.

/** Rows by tab, in the order of ALL_TABS. Empty rows and removed records are left out. */
type Everything = string[][][];

export async function readSheets(): Promise<Everything> {
  invalidateSettings();
  forgetRecordsSheet();
  const [settings, records] = await Promise.all([settingsSheetRows(), recordsSheetRows()]).catch((error) => {
    throw error instanceof RecordsNotPrivate ? new SheetWriteError(error.message) : error;
  });
  const byTitle = new Map([
    ...(Object.keys(TABS) as TabKey[]).map((k) => [TABS[k].title, settings[k]] as const),
    ...(Object.keys(TABLES) as TableKey[]).map((k) => [TABLES[k].title, records[k]] as const),
  ]);
  return ALL_TABS.map((tab) => byTitle.get(tab.title)!.map((r) => normalizeRow(tab, r)).filter((r) => (tab.private ? r[0] : r.some(Boolean))));
}

/** The database keeps one row per person, location and record. The sheets never checked. */
function checkNoRepeats(all: Everything) {
  ALL_TABS.forEach((tab, i) => {
    const { unique, columns } = dbTable(tab);
    if (!unique) return;
    const at = columns.indexOf(unique.column);
    const seen = new Set<string>();
    for (const row of all[i]) {
      const name = unique.ignoreCase ? row[at].toLowerCase() : row[at];
      if (name && seen.has(name)) {
        throw new SheetWriteError(`"${row[at]}" is in the ${tab.title} tab of ${tab.private ? "_Hub Records" : "_Hub Settings"} twice. Delete the row you don't need in Google Sheets, then try again.`);
      }
      seen.add(name);
    }
  });
}

const same = (a: Everything, b: Everything) => JSON.stringify(a) === JSON.stringify(b);

/** Copies everything, checks it, and switches the hub over. Returns how many rows were moved. */
export async function moveToDatabase(by: string, pauseMs = 5_000): Promise<number> {
  if (isDemo || !databaseConnected()) throw new SheetWriteError("There's no database connected yet.");
  // Previews can share the live database, but the live hub might not know how to use it yet.
  if (process.env.VERCEL_ENV === "preview") throw new SheetWriteError("This is a preview. Move the records from the live hub instead.");

  const token = randomUUID();
  const started = await query(
    `INSERT INTO hub.state AS s (home, since, by_whom, token) VALUES ('moving', now(), $1, $2)
     ON CONFLICT (one) DO UPDATE SET home = 'moving', since = now(), by_whom = $1, token = $2
     WHERE s.home = 'sheets' OR (s.home = 'moving' AND s.since < now() - interval '${MOVE_MINUTES} minutes')
     RETURNING home`,
    [by, token],
  );
  if (!started.length) throw new SheetWriteError("The records have already moved, or someone else is moving them now. Reload the page.");

  try {
    // From here on nothing new is saved to the sheets. Let saves that had already started finish.
    await new Promise((done) => setTimeout(done, pauseMs));
    const before = await readSheets();
    const settingsTabs = Object.keys(TABS).length;
    if (!before.slice(0, settingsTabs).some((rows) => rows.length)) throw new SheetWriteError("The _Hub Settings sheet came back empty, so nothing was moved.");
    checkNoRepeats(before);

    await transaction(async (run) => {
      const mine = await run(`SELECT 1 FROM hub.state WHERE home = 'moving' AND token = $1 AND since > now() - interval '${MOVE_MINUTES - 1} minutes' FOR UPDATE`, [token]);
      if (!mine.length) throw new SheetWriteError("The move took too long, so the hub stayed on Google Sheets. Try again.");
      // Only a move that didn't finish could have left anything here.
      await run(`TRUNCATE ${ALL_TABS.map((t) => dbTable(t).name).join(", ")} RESTART IDENTITY`);
      for (const [i, tab] of ALL_TABS.entries()) if (before[i].length) await dbAppend(tab, before[i], run);
      if (!same(await dbTabs(ALL_TABS, run), before)) throw new SheetWriteError("The copy in the database didn't match the sheets, so the hub stayed on Google Sheets.");
      if (!same(await readSheets(), before)) throw new SheetWriteError("Something in the sheets changed during the move, so the hub stayed on Google Sheets. Try again.");
      await run("UPDATE hub.state SET home = 'database', since = now()");
    });
    return before.reduce((n, rows) => n + rows.length, 0);
  } catch (error) {
    await query("UPDATE hub.state SET home = 'sheets', since = now() WHERE home = 'moving' AND token = $1", [token]).catch((e) => console.error("Couldn't call off the move:", e));
    throw error;
  } finally {
    invalidateSettings();
    invalidateRecords();
  }
}

export interface Count {
  title: string;
  table: string;
  rows: number;
}

export async function countRecords(from: "sheets" | "database"): Promise<Count[]> {
  const all = from === "database" ? await dbTabs(ALL_TABS) : await readSheets();
  return ALL_TABS.map((tab, i) => ({ title: tab.title, table: dbTable(tab).title, rows: all[i].length }));
}
