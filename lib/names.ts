import { slugify } from "./months";
import type { Script } from "./types";

// Folder names in Drive, worked out the same way everywhere.

export function safeName(text: string) {
  return text.replace(/[/\\]/g, "-").replace(/\s+/g, " ").trim().slice(0, 120) || "Untitled";
}

/** Two scripts with the same title in one month get "(2)" on the second folder. */
export function scriptFolderName(script: Pick<Script, "id" | "title" | "folder">) {
  if (script.folder) return safeName(script.folder);
  const suffix = script.id.slice(slugify(script.title).length).match(/^-(\d+)$/)?.[1];
  return safeName(suffix ? `${script.title} (${suffix})` : script.title);
}

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Lists are stored in one cell with semicolons, since location names have commas in them. */
export const splitList = (raw: string) =>
  raw
    .split(";")
    .map((s) => s.trim())
    .filter(Boolean);
