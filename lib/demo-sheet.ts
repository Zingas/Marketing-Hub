import { DEMO_ROWS } from "./demo";
import type { Tab, TabKey } from "./tabs";
import { TABS } from "./tabs";

// Demo mode's stand-in for the Google Sheet: rows kept in memory until the server restarts.
// It hangs off globalThis because Next bundles pages and actions separately.

const store = globalThis as typeof globalThis & { __hubDemoSheet?: Map<string, string[][]> };

function sheet() {
  store.__hubDemoSheet ??= new Map((Object.keys(TABS) as TabKey[]).map((k) => [TABS[k].title, DEMO_ROWS[k].map((r) => [...r])]));
  return store.__hubDemoSheet;
}

/** The live array of data rows (no header), so writes can change it in place. */
export function demoTab(tab: Tab): string[][] {
  return sheet().get(tab.title)!;
}
