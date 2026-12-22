import { DEMO_ROWS } from "./demo";
import { DEMO_RECORDS } from "./demo-records";
import { TABLE_KEYS, TABLES } from "./tables";
import type { Tab, TabKey } from "./tabs";
import { TABS } from "./tabs";

// Demo mode's stand-in for the Google Sheets: rows kept in memory until the server restarts.
// It hangs off globalThis because Next bundles pages and actions separately.

const store = globalThis as typeof globalThis & { __hubDemoSheet?: Map<string, string[][]> };

function sheet() {
  store.__hubDemoSheet ??= new Map([
    ...(Object.keys(TABS) as TabKey[]).map((k): [string, string[][]] => [TABS[k].title, DEMO_ROWS[k].map((r) => [...r])]),
    ...TABLE_KEYS.map((k): [string, string[][]] => [
      TABLES[k].title,
      (DEMO_RECORDS[k] ?? []).map((record) => (TABLES[k].fields as readonly string[]).map((f) => (record as Record<string, string>)[f] ?? "")),
    ]),
  ]);
  return store.__hubDemoSheet;
}

/** The live array of data rows (no header), so writes can change it in place. */
export function demoTab(tab: Tab): string[][] {
  return sheet().get(tab.title)!;
}
