import { scriptFolderName } from "./names";
import type { HubLocation, Script } from "./types";

// HQ writes one script with blanks, and each location reads its own version. Blanks look like
// [town] and [neighborhood]. Other brackets, like [your name], are left for the person filming.

export const BLANKS = [
  { blank: "[town]", means: "the location's town" },
  { blank: "[neighborhood]", means: "a neighborhood HQ picked for the location" },
] as const;

type Place = Pick<HubLocation, "town" | "neighborhood" | "displayName">;

export function fillText(text: string, place: Place): string {
  return text
    .replace(/\[(?:town|city)\]/gi, place.town || place.displayName)
    // With no neighborhood on file, the person filming fills it in themselves.
    .replace(/\[(?:neighborhood|neighbourhood)\]/gi, place.neighborhood || "[your neighborhood]");
}

export function hasBlanks(script: Pick<Script, "title" | "script" | "notes">): boolean {
  return /\[(town|city|neighborhood|neighbourhood)\]/i.test([script.title, script.script, ...script.notes].join("\n"));
}

/** The script as one location reads it. The upload folder keeps the name HQ's version gave it. */
export function fillScript(script: Script, place: Place): Script {
  if (!hasBlanks(script)) return script;
  return {
    ...script,
    folder: script.folder || scriptFolderName(script),
    title: fillText(script.title, place),
    script: fillText(script.script, place),
    notes: script.notes.map((n) => fillText(n, place)),
  };
}
