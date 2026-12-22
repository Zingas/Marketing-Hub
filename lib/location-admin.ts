import "server-only";
import { parseDate } from "./dates";
import { findLocation } from "./locations";
import { getSettingsFresh } from "./settings";
import { appendRow, deleteRow, readRows, SheetWriteError, updateRow } from "./sheet-write";
import { TABS } from "./tabs";
import type { HubLocation, LocationStatus } from "./types";

// What the admin Locations pages change.

export { SheetWriteError };

const STATUSES: LocationStatus[] = ["Pre-launch", "Open", "Archived"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const same = (a: string | undefined, b: string) => (a ?? "").trim().toLowerCase() === b.trim().toLowerCase();

export function cleanStatus(raw: string): LocationStatus {
  return STATUSES.find((s) => s === raw) ?? "Pre-launch";
}

function locationRow(l: HubLocation): string[] {
  return [l.name, l.displayName, l.launchDate, l.territory, l.status];
}

/** Checks the fields typed into the location form. Returns an error message or the cleaned location. */
export function readLocationForm(form: FormData, name: string): HubLocation | string {
  const displayName = String(form.get("displayName") ?? "").trim();
  const launchRaw = String(form.get("launchDate") ?? "").trim();
  const launchDate = launchRaw ? parseDate(launchRaw) : "";
  if (!name) return "Give the location a name.";
  if (name.length > 80) return "Keep the location name under 80 characters.";
  if (/[/\\;]/.test(name)) return "The location name can't contain slashes or semicolons.";
  if (launchRaw && !launchDate) return "The launch date doesn't look like a date.";
  return {
    name,
    displayName: (displayName || name).slice(0, 80),
    launchDate,
    territory: String(form.get("territory") ?? "").trim().slice(0, 120),
    status: cleanStatus(String(form.get("status") ?? "")),
  };
}

export async function createLocation(location: HubLocation) {
  const settings = await getSettingsFresh();
  if (settings.locations.some((l) => same(l.name, location.name))) throw new SheetWriteError(`There's already a location called ${location.name}.`);
  await appendRow(TABS.locations, locationRow(location));
}

/** Saves a location's details. Locations that only appeared on the Users tab get a Locations row. */
export async function saveLocation(location: HubLocation) {
  const rows = await readRows(TABS.locations);
  const found = rows.find((r) => same(r.values[0], location.name));
  if (found) await updateRow(TABS.locations, found.row, locationRow({ ...location, name: found.values[0] }));
  else await appendRow(TABS.locations, locationRow(location));
}

export async function setStatus(name: string, status: LocationStatus) {
  const settings = await getSettingsFresh();
  const location = findLocation(settings, name);
  if (!location) throw new SheetWriteError("That location doesn't exist.");
  await saveLocation({ ...location, status });
}

/** Adds someone to a location, or moves them there if they're already on the Users tab. Returns a note for the page. */
export async function addPerson(locationName: string, input: { email: string; name: string; position: string }): Promise<string> {
  const email = input.email.trim().toLowerCase();
  if (!EMAIL.test(email)) throw new SheetWriteError("That email address doesn't look right.");
  const name = input.name.trim().slice(0, 80);
  const position = input.position === "Owner" ? "Owner" : "Team";
  const settings = await getSettingsFresh();
  const location = findLocation(settings, locationName);
  if (!location) throw new SheetWriteError("That location doesn't exist.");
  const existing = settings.users.find((u) => u.email === email);
  if (existing && same(existing.location, location.name)) throw new SheetWriteError(`${email} already has access to ${location.displayName}.`);

  const row = (await readRows(TABS.users)).find((r) => same(r.values[0], email));
  if (row) {
    const [address, oldName, , role] = row.values;
    await updateRow(TABS.users, row.row, [address, name || oldName, location.name, role || "franchisee", position]);
  } else {
    await appendRow(TABS.users, [email, name, location.name, "franchisee", position]);
  }
  return existing?.location
    ? `Moved ${name || existing.name || email} from ${findLocation(settings, existing.location)?.displayName ?? existing.location} to ${location.displayName}.`
    : `${name || email} can now sign in and see ${location.displayName}.`;
}

export async function setPosition(email: string, position: string) {
  const value = position === "Owner" ? "Owner" : "Team";
  const rows = await readRows(TABS.users);
  const row = rows.find((r) => same(r.values[0], email));
  if (!row) throw new SheetWriteError("That person isn't in the hub anymore.");
  const values = [...row.values];
  values[4] = value;
  await updateRow(TABS.users, row.row, values);
}

/**
 * Takes someone off a location. Franchisees lose access entirely (their Users row is
 * deleted); HQ admins keep their access and just stop being linked to the location.
 */
export async function removePerson(locationName: string, email: string) {
  const rows = await readRows(TABS.users);
  const row = rows.find((r) => same(r.values[0], email) && same(r.values[2], locationName));
  if (!row) throw new SheetWriteError("That person isn't linked to this location anymore.");
  if (same(row.values[3], "admin")) {
    const values = [...row.values];
    values[2] = "";
    await updateRow(TABS.users, row.row, values);
  } else {
    await deleteRow(TABS.users, row.row);
  }
}
