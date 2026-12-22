import { parseMonth, slugify } from "./months";
import { rowRef, TABS } from "./tabs";
import type { Script } from "./types";

/** Several locations share one cell, separated by semicolons (names have commas in them). */
export const LOCATION_SEPARATOR = "; ";

/** "Omaha, NE; Vero Beach, FL" → both. Blank means every location. */
export function parseScriptLocations(cell: string): string[] {
  return cell
    .split(/[;\n]/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/**
 * Turns stored rows into scripts, drafts included. Columns are in lib/tabs.ts. Status is
 * "Draft" or "Published"; blank counts as published, as it did before drafts existed.
 */
export function parseScripts(rows: string[][]): Script[] {
  const seen = new Set<string>();
  const scripts: Script[] = [];
  for (const row of rows) {
    const [rawMonth = "", title = "", script = "", notes = "", length = "", exampleUrl = "", location = "", status = "", folder = ""] = row;
    const month = parseMonth(rawMonth);
    if (!month || !title) continue;
    // The id names the script's upload folder. Scripts saved in the hub carry a folder name that's
    // unique within the month; older rows get "-2" on the second of two matching titles.
    const scope = `${month}/${location.trim().toLowerCase()}`;
    const base = slugify(folder || title);
    let id = base;
    for (let n = 2; !folder && seen.has(`${scope}/${id}`); n++) id = `${base}-${n}`;
    seen.add(`${scope}/${id}`);
    scripts.push({
      id,
      month,
      title,
      script,
      notes: notes
        .split(/\n+/)
        .map((line) => line.replace(/^[-•*]\s*/, "").trim())
        .filter(Boolean),
      length,
      exampleUrl: /^https?:\/\//.test(exampleUrl) ? exampleUrl : undefined,
      locations: parseScriptLocations(location),
      draft: /^draft/i.test(status),
      folder,
      ref: rowRef(TABS.scripts, row),
    });
  }
  return scripts;
}
