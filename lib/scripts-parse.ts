import { parseMonth, slugify } from "./months";
import type { Script } from "./types";

/**
 * Turns rows from the Scripts tab into scripts:
 *   Month | Title | Script | Filming notes | Length | Example link | Location
 * Location names the location the script was written for. Blank means every location.
 */
export function parseScripts(rows: string[][]): Script[] {
  const seen = new Set<string>();
  const scripts: Script[] = [];
  for (const [rawMonth = "", title = "", script = "", notes = "", length = "", exampleUrl = "", location = ""] of rows) {
    const month = parseMonth(rawMonth);
    if (!month || !title) continue;
    // The id names the script's upload folder, so it must stay unique within a location's month.
    const scope = `${month}/${location.trim().toLowerCase()}`;
    let id = slugify(title);
    for (let n = 2; seen.has(`${scope}/${id}`); n++) id = `${slugify(title)}-${n}`;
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
      location: location.trim(),
    });
  }
  return scripts;
}
