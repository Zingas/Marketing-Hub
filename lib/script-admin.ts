import "server-only";
import { activeLocations, allLocations } from "./locations";
import { isMonth, monthLabel, slugify } from "./months";
import { LOCATION_SEPARATOR, parseScripts } from "./scripts-parse";
import { getSettingsFresh } from "./settings";
import { appendRow, appendRows, findRow, readRows, removeRecord, SheetWriteError, updateRow, updateRows } from "./sheet-write";
import { TABS } from "./tabs";
import type { HubSettings, Script } from "./types";
import { hasClips, safeName, scriptFolderName } from "./uploads";

// What HQ's Scripts pages change.

export const MAX_TITLE = 80;
const MAX_TEXT = 10_000;

export interface ScriptInput {
  month: string;
  title: string;
  script: string;
  notes: string;
  length: string;
  exampleUrl: string;
  /** Empty means every location. */
  locations: string[];
  draft: boolean;
}

export function readScriptForm(form: FormData): ScriptInput {
  const text = (key: string) => String(form.get(key) ?? "").replace(/\r\n?/g, "\n").trim();
  const input: ScriptInput = {
    month: text("month"),
    title: text("title").replace(/\s+/g, " "),
    script: text("script"),
    notes: text("notes"),
    length: text("length").slice(0, 60),
    exampleUrl: text("exampleUrl"),
    locations: form.get("audience") === "some" ? form.getAll("locations").map(String) : [],
    draft: form.get("intent") !== "publish",
  };
  if (!input.title) throw new SheetWriteError("Give the script a title.");
  if (input.title.length > MAX_TITLE) throw new SheetWriteError(`Keep the title under ${MAX_TITLE} characters.`);
  if (!isMonth(input.month)) throw new SheetWriteError("Pick a month.");
  if (input.script.length > MAX_TEXT || input.notes.length > MAX_TEXT) throw new SheetWriteError("That's too long to save. Keep the script and the filming notes under 10,000 characters each.");
  if (input.exampleUrl && !/^https?:\/\/\S+$/i.test(input.exampleUrl)) throw new SheetWriteError("The example link needs to start with https://.");
  if (form.get("audience") === "some" && !input.locations.length) throw new SheetWriteError("Pick at least one location, or choose every location.");
  if (!input.draft && !input.script && !input.notes) throw new SheetWriteError("Write the script or some filming notes before publishing.");
  return input;
}

const toRow = (s: ScriptInput, folder: string) => [
  s.month,
  s.title,
  s.script,
  s.notes,
  s.length,
  s.exampleUrl,
  s.locations.join(LOCATION_SEPARATOR),
  s.draft ? "Draft" : "Published",
  folder,
];

/** A folder name no other script uses that month, so two scripts never share an upload folder. */
function folderFor(title: string, month: string, others: Script[]): string {
  const taken = new Set(others.filter((s) => s.month === month).map((s) => s.id));
  const base = safeName(title);
  let name = base;
  // Trimmed so the number survives slugify's length limit.
  for (let n = 2; taken.has(slugify(name)); n++) name = `${base.slice(0, 50).trim()} (${n})`;
  return name;
}

function checkLocations(settings: HubSettings, names: string[]) {
  const known = new Set(allLocations(settings).map((l) => l.name));
  const missing = names.find((n) => !known.has(n));
  if (missing) throw new SheetWriteError(`There's no location called ${missing} anymore.`);
}

function audience(settings: HubSettings, script: { locations: string[] }) {
  return script.locations.length ? script.locations : activeLocations(settings).map((l) => l.name);
}

/** Adds a script, or saves changes to the one `ref` names. Returns whether it was already published that month. */
export async function saveScript(input: ScriptInput, ref: string): Promise<boolean> {
  const settings = await getSettingsFresh();
  checkLocations(settings, input.locations);
  const rows = await readRows(TABS.scripts);
  const all = parseScripts(rows.map((r) => r.values));

  if (!ref) {
    await appendRow(TABS.scripts, toRow(input, folderFor(input.title, input.month, all)));
    return false;
  }
  const row = findRow(TABS.scripts, rows, ref);
  const old = all.find((s) => s.ref === ref);
  if (!old) throw new SheetWriteError("That script can't be read. Make a new one instead.");
  let folder = scriptFolderName(old);
  if (old.month !== input.month) {
    // Clips are filed by month, so moving the script would leave them behind.
    if (await hasClips(old, audience(settings, old))) {
      throw new SheetWriteError(`People have already uploaded clips for this script, so it has to stay in ${monthLabel(old.month)}. Duplicate it into the other month instead.`);
    }
    folder = folderFor(input.title, input.month, all.filter((s) => s !== old));
  }
  await updateRow(TABS.scripts, row.row, toRow(input, folder));
  return !old.draft && old.month === input.month;
}

/** Rewrites a script as stored, with a different status. */
function withStatus(values: string[], script: Script, draft: boolean) {
  const next = [...values];
  next[7] = draft ? "Draft" : "Published";
  next[8] = scriptFolderName(script);
  return next;
}

export async function setScriptDraft(ref: string, draft: boolean): Promise<Script> {
  const rows = await readRows(TABS.scripts);
  const row = findRow(TABS.scripts, rows, ref);
  const script = parseScripts(rows.map((r) => r.values)).find((s) => s.ref === ref);
  if (!script) throw new SheetWriteError("That script can't be read. Make a new one instead.");
  if (!draft && !script.script && !script.notes.length) throw new SheetWriteError("Write the script or some filming notes before publishing.");
  await updateRow(TABS.scripts, row.row, withStatus(row.values, script, draft));
  return script;
}

export async function deleteScript(ref: string) {
  await removeRecord(TABS.scripts, ref);
}

/** Publishes the drafts the person was looking at. */
export async function publishDrafts(refs: string[]): Promise<Script[]> {
  const rows = await readRows(TABS.scripts);
  const all = parseScripts(rows.map((r) => r.values));
  const updates = refs.map((ref) => {
    const row = findRow(TABS.scripts, rows, ref);
    const script = all.find((s) => s.ref === ref)!;
    if (!script.script && !script.notes.length) throw new SheetWriteError(`"${script.title}" is empty. Write it or delete it, then publish the rest.`);
    return { script, row: row.row, values: withStatus(row.values, script, false) };
  });
  await updateRows(TABS.scripts, updates);
  return updates.map((u) => u.script);
}

/** Copies scripts into another month as drafts. A location sends every copy to just that location. */
export async function copyScripts(refs: string[], month: string, location: string): Promise<number> {
  if (!isMonth(month)) throw new SheetWriteError("Pick a month to copy to.");
  const settings = await getSettingsFresh();
  if (location) checkLocations(settings, [location]);
  const all = [...settings.allScripts];
  const copies = refs.map((ref) => {
    const from = all.find((s) => s.ref === ref);
    if (!from) throw new SheetWriteError("Someone changed one of these scripts since you opened the page. Reload it and try again.");
    const folder = folderFor(from.title, month, all);
    all.push({ ...from, month, id: slugify(folder), folder });
    return toRow(
      {
        month,
        title: from.title,
        script: from.script,
        notes: from.notes.join("\n"),
        length: from.length,
        exampleUrl: from.exampleUrl ?? "",
        locations: location ? [location] : from.locations,
        draft: true,
      },
      folder,
    );
  });
  await appendRows(TABS.scripts, copies);
  return copies.length;
}
