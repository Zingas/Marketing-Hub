import { TABLE_KEYS, TABLES } from "./tables";
import { TABS, type Tab, type TabKey } from "./tabs";

// How each kind of record is laid out in the database: one table each, in the "hub" schema, with
// one text column per field. The names come from lib/tabs.ts and lib/tables.ts, so a field added
// there gets its column by itself (see ensureSchema in lib/db.ts). Renaming one there would start
// a new, empty column, so rename the column in the database at the same time.

export interface DbTable {
  /** Quoted and ready to go in a statement, like hub."library_files". */
  name: string;
  /** The table's own name, like library_files. */
  title: string;
  /** In the same order as the tab's cells. */
  columns: string[];
  /** The columns nobody may repeat, if there are any. Blank ones don't count. */
  unique?: { column: string; ignoreCase: boolean };
}

/** "Go-to-market fund" → go_to_market_fund, "paidPlanned" → paid_planned */
const snake = (text: string) =>
  text
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

/** People are known by their email and locations by their name. Private records all have an id. */
const NAMED_BY: Record<string, string> = { [TABS.users.title]: "email", [TABS.locations.title]: "location" };

export function dbTable(tab: Tab): DbTable {
  const title = snake(tab.title);
  const fields = "fields" in tab ? (tab.fields as readonly string[]) : tab.headers;
  const column = tab.private ? "id" : NAMED_BY[tab.title];
  return { title, name: `hub."${title}"`, columns: fields.map(snake), unique: column ? { column, ignoreCase: !tab.private } : undefined };
}

/** Every kind of record the hub keeps. */
export const ALL_TABS: readonly Tab[] = [...(Object.keys(TABS) as TabKey[]).map((k) => TABS[k]), ...TABLE_KEYS.map((k) => TABLES[k])];
