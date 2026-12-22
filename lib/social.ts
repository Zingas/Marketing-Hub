import "server-only";
import { activeLocations, emailsAt, findLocation, scriptsFor } from "./locations";
import { currentMonth, isMonth } from "./months";
import { can } from "./permissions";
import { getSettings } from "./settings";
import type { HubSettings, Script, Upload, Viewer } from "./types";
import { ensureFolders, isPrivatePath, jobsFolder, listUploads, safeName, type StoredClip, type UploadFolders } from "./uploads";

export { emailsAt };

/** Every location that isn't archived, by name, in display order. */
export function locationsOf(settings: HubSettings): string[] {
  return activeLocations(settings).map((l) => l.name);
}

/**
 * Which location this person is working with. People at a location always get their own;
 * HQ can pick any location.
 */
export function pickLocation(viewer: Viewer, settings: HubSettings, requested?: string | null): string | null {
  if (can(viewer, "allLocations")) {
    const found = findLocation(settings, requested);
    if (found) return found.name;
    return viewer.location || locationsOf(settings)[0] || null;
  }
  return viewer.location || null;
}

type Target = { ok: true; script: Script; location: string; folderId: string } | { ok: false; status: number; message: string };

/** Whether someone may watch an uploaded clip: HQ, the location it came from, and editors once it's approved. */
export function mayWatch(viewer: Viewer, clip: StoredClip): boolean {
  if (isPrivatePath(clip.path)) return false;
  if (can(viewer, "review")) return true;
  if (can(viewer, "hub")) return Boolean(viewer.location) && safeName(viewer.location).toLowerCase() === clip.path[0].toLowerCase();
  return can(viewer, "editing") && clip.review === "approved";
}

/** This month's job photo folder for the person's location. */
export async function resolveJobs(viewer: Viewer, wanted?: string | null): Promise<{ ok: true; location: string; folderId: string } | { ok: false; status: number; message: string }> {
  const settings = await getSettings();
  const location = pickLocation(viewer, settings, wanted);
  if (!location) return { ok: false, status: 403, message: "Your account isn't linked to a location yet. Ask the marketing team to add you to your location." };
  return { ok: true, location, folderId: await jobsFolder(location, currentMonth(), emailsAt(settings, location)) };
}

/** Resolves an upload request to a script folder the person is allowed to use. */
export async function resolveTarget(viewer: Viewer, input: { month?: string | null; script?: string | null; location?: string | null }): Promise<Target> {
  const settings = await getSettings();
  const location = pickLocation(viewer, settings, input.location);
  if (!location) {
    return { ok: false, status: 403, message: "Your account isn't linked to a location yet. Ask the marketing team to add you to your location." };
  }
  if (!isMonth(input.month ?? undefined)) return { ok: false, status: 400, message: "Missing or invalid month." };
  const script = scriptsFor(settings, location, input.month!).find((s) => s.id === input.script);
  if (!script) return { ok: false, status: 404, message: "That script isn't on this month's list anymore. Reload the page." };
  const folders = await ensureFolders(location, script.month, [script], emailsAt(settings, location));
  return { ok: true, script, location, folderId: folders.scriptFolderIds[script.id] };
}

/** A location's scripts for a month, with what's been uploaded under each. Creates the folders if needed. */
export async function loadClips(
  settings: HubSettings,
  location: string,
  month: string,
): Promise<{ scripts: Script[]; folders: UploadFolders | null; uploads: Record<string, Upload[]> }> {
  const scripts = scriptsFor(settings, location, month);
  if (!scripts.length) return { scripts, folders: null, uploads: {} };
  const folders = await ensureFolders(location, month, scripts, emailsAt(settings, location));
  const lists = await Promise.all(scripts.map((s) => listUploads(folders.scriptFolderIds[s.id])));
  return { scripts, folders, uploads: Object.fromEntries(scripts.map((s, i) => [s.id, lists[i]])) };
}
