import "server-only";
import { isDemo } from "./config";
import { parseDate } from "./dates";
import { demoSettings } from "./demo";
import { findLocation } from "./locations";
import { getSettingsFresh, TABS } from "./settings";
import { appendRow, deleteRow, readRows, SheetWriteError, updateRow } from "./sheet-write";
import type { HubLocation, LocationStatus } from "./types";

// What the admin Locations pages change. Everything is written to the settings sheet
// (Locations and Users tabs), so the sheet stays the one place the hub reads from.
// In demo mode changes are kept in memory until the server restarts.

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
  if (/[/\\]/.test(name)) return "The location name can't contain slashes.";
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
  if (isDemo) {
    demoSettings.locations.push(location);
    return;
  }
  await appendRow(TABS.locations, locationRow(location));
}

/** Saves a location's details. Locations that only appeared on the Users tab get a Locations row. */
export async function saveLocation(location: HubLocation) {
  if (isDemo) {
    const i = demoSettings.locations.findIndex((l) => same(l.name, location.name));
    if (i >= 0) demoSettings.locations[i] = location;
    else demoSettings.locations.push(location);
    return;
  }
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

  if (isDemo) {
    if (existing) Object.assign(existing, { location: location.name, position, name: name || existing.name });
    else demoSettings.users.push({ email, name, location: location.name, role: "franchisee", position });
  } else {
    const rows = await readRows(TABS.users);
    const row = rows.find((r) => same(r.values[0], email));
    if (row) {
      const [, oldName, , role] = row.values;
      await updateRow(TABS.users, row.row, [row.values[0], name || oldName || "", location.name, role || "franchisee", position]);
    } else {
      await appendRow(TABS.users, [email, name, location.name, "franchisee", position]);
    }
  }
  return existing?.location
    ? `Moved ${name || existing.name || email} from ${findLocation(settings, existing.location)?.displayName ?? existing.location} to ${location.displayName}.`
    : `${name || email} can now sign in and see ${location.displayName}.`;
}

export async function setPosition(email: string, position: string) {
  const value = position === "Owner" ? "Owner" : "Team";
  if (isDemo) {
    const user = demoSettings.users.find((u) => u.email === email.toLowerCase());
    if (user) user.position = value;
    return;
  }
  const rows = await readRows(TABS.users);
  const row = rows.find((r) => same(r.values[0], email));
  if (!row) throw new SheetWriteError("That person isn't on the Users tab anymore.");
  const values = [...row.values, "", "", "", "", ""].slice(0, 5);
  values[4] = value;
  await updateRow(TABS.users, row.row, values);
}

/**
 * Takes someone off a location. Franchisees lose access entirely (their Users row is
 * deleted); HQ admins keep their access and just stop being linked to the location.
 */
export async function removePerson(locationName: string, email: string) {
  if (isDemo) {
    const i = demoSettings.users.findIndex((u) => u.email === email.toLowerCase() && same(u.location, locationName));
    if (i < 0) return;
    if (demoSettings.users[i].role === "admin") demoSettings.users[i].location = "";
    else demoSettings.users.splice(i, 1);
    return;
  }
  const rows = await readRows(TABS.users);
  const row = rows.find((r) => same(r.values[0], email) && same(r.values[2], locationName));
  if (!row) throw new SheetWriteError("That person isn't linked to this location anymore.");
  if (same(row.values[3], "admin")) {
    const values = [...row.values, "", "", "", "", ""].slice(0, 5);
    values[2] = "";
    await updateRow(TABS.users, row.row, values);
  } else {
    await deleteRow(TABS.users, row.row);
  }
}
