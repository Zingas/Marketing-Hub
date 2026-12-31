import "server-only";
import { back, field } from "./admin-action";
import { activeLocations, findLocation } from "./locations";
import { sameName, splitList } from "./names";
import { can, type Permission } from "./permissions";
import { requirePermission, requireViewer } from "./session";
import { getSettings, getSettingsForAdmin, getSettingsFresh } from "./settings";
import { SheetWriteError } from "./sheet-write";
import { pickLocation } from "./social";
import type { HubLocation, HubSettings, Viewer } from "./types";

// Pages about one location. People at a location always get their own; HQ picks one.

export interface PlacePage {
  viewer: Viewer;
  settings: HubSettings;
  place: HubLocation | null;
  /** True when HQ can switch between locations. */
  canSwitch: boolean;
  /** Adds the location to a link, so HQ stays on the one they picked. */
  href: (path: string) => string;
}

export async function openPlace(permission: Permission, wanted?: string): Promise<PlacePage> {
  const viewer = await requirePermission(permission);
  const canSwitch = can(viewer, "allLocations");
  const settings = canSwitch ? await getSettingsForAdmin() : await getSettings();
  const place = findLocation(settings, pickLocation(viewer, settings, wanted));
  return { viewer, settings, place, canSwitch, href: (path) => (canSwitch && place ? withLocation(path, place.name) : path) };
}

/**
 * For pages that mix one location's files with shared ones. HQ gets the location they picked, or their
 * own, or none. It never falls back to some other location, whose files would look like everyone's.
 */
export async function openToolkit(wanted?: string): Promise<Omit<PlacePage, "href">> {
  const viewer = await requireViewer();
  const canSwitch = can(viewer, "allLocations");
  const settings = canSwitch ? await getSettingsForAdmin() : await getSettings();
  return { viewer, settings, canSwitch, place: findLocation(settings, canSwitch ? (wanted ?? viewer.location) : viewer.location) };
}

export function withLocation(path: string, location: string): string {
  return `${path}${path.includes("?") ? "&" : "?"}location=${encodeURIComponent(location)}`;
}

/**
 * Checks who's making a change and where. People at a location can only ever change their own,
 * whatever the form says; HQ changes the location named in it.
 */
export async function actAt(permission: Permission, form: FormData, page: string): Promise<{ viewer: Viewer; place: HubLocation; page: string }> {
  const viewer = await requirePermission(permission);
  const settings = await getSettingsFresh();
  const across = can(viewer, "allLocations");
  const place = findLocation(settings, across ? field(form, "location") : viewer.location);
  if (!place) back(page, "error", across ? "Pick a location first." : "Your account isn't linked to a location yet. Ask the marketing team to add you to yours.");
  return { viewer, place, page: across ? withLocation(page, place.name) : page };
}

/** Refuses a change to another location's record. Use inside changeRecord, or as dropRecord's check. */
export function checkOurs(record: { location: string }, place: HubLocation) {
  if (!sameName(record.location, place.name)) throw new SheetWriteError("That belongs to another location, so nothing was changed.");
}

export { sameName };

/** The locations ticked in a form, as they're stored: "" when none or all are ticked. */
export async function pickedLocations(form: FormData): Promise<string> {
  const settings = await getSettingsFresh();
  const active = activeLocations(settings);
  const ticked = form.getAll("locations").flatMap((n) => findLocation(settings, String(n))?.name ?? []);
  return ticked.length === 0 || active.every((l) => ticked.includes(l.name)) ? "" : [...new Set(ticked)].join("; ");
}

/** Whether something saved for a list of locations is for this one. Blank means everyone. */
export function isForLocations(list: string, location: string): boolean {
  const names = splitList(list);
  return !names.length || names.some((n) => sameName(n, location));
}
