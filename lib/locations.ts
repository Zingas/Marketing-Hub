import { currentMonth } from "./months";
import { can } from "./permissions";
import { fillScript } from "./script-fill";
import type { HubLocation, HubSettings, HubUser, PlanItem, Script } from "./types";

// Locations come from the Locations tab, plus any location a person is linked to that
// isn't on it yet, so people added before the Locations tab existed keep working.

export function allLocations(settings: HubSettings): HubLocation[] {
  const byKey = new Map(settings.locations.map((l) => [l.name.toLowerCase(), l]));
  for (const u of settings.users) {
    if (u.location && !byKey.has(u.location.toLowerCase())) {
      byKey.set(u.location.toLowerCase(), { name: u.location, displayName: u.location, launchDate: "", territory: "", status: "Pre-launch", town: u.location.split(",")[0].trim(), neighborhood: "", territories: 0 });
    }
  }
  return [...byKey.values()].sort((a, b) => a.displayName.localeCompare(b.displayName));
}

/** Locations that aren't archived. */
export function activeLocations(settings: HubSettings): HubLocation[] {
  return allLocations(settings).filter((l) => l.status !== "Archived");
}

export function findLocation(settings: HubSettings, name: string | null | undefined): HubLocation | null {
  if (!name) return null;
  const key = name.toLowerCase();
  return allLocations(settings).find((l) => l.name.toLowerCase() === key) ?? null;
}

export function isArchived(settings: HubSettings, name: string): boolean {
  return settings.locations.some((l) => l.name.toLowerCase() === name.toLowerCase() && l.status === "Archived");
}

export function peopleAt(settings: HubSettings, name: string): HubUser[] {
  const key = name.toLowerCase();
  return settings.users
    .filter((u) => u.location.toLowerCase() === key)
    .sort((a, b) => (a.position === "Owner" ? 0 : 1) - (b.position === "Owner" ? 0 : 1) || a.name.localeCompare(b.name));
}

export function emailsAt(settings: HubSettings, name: string): string[] {
  return peopleAt(settings, name).map((u) => u.email);
}

/** Who hears about work to do at a location: its owners, or everyone who can upload if no one's marked as the owner. */
export function ownersAt(settings: HubSettings, name: string): string[] {
  const workers = workersAt(settings, name);
  const owners = peopleAt(settings, name).filter((u) => u.position === "Owner" && workers.includes(u.email));
  return owners.length ? owners.map((u) => u.email) : workers;
}

/** The location's own people who can film, upload and send requests. */
export function workersAt(settings: HubSettings, name: string): string[] {
  return peopleAt(settings, name)
    .filter((u) => can(u, "work"))
    .map((u) => u.email);
}

export function planFor(settings: HubSettings, name: string): { stats: PlanItem[]; milestones: PlanItem[]; phases: PlanItem[] } {
  const key = name.toLowerCase();
  const items = settings.plan.filter((p) => p.location.toLowerCase() === key);
  const byDate = (a: PlanItem, b: PlanItem) => a.date.localeCompare(b.date);
  return {
    stats: items.filter((p) => p.kind === "stat"),
    milestones: items.filter((p) => p.kind === "milestone" && p.date).sort(byDate),
    phases: items.filter((p) => p.kind === "phase" && p.date).sort(byDate),
  };
}

/** Whether a script was written for this location (or for every location). */
export function isFor(script: Script, location: string): boolean {
  const key = location.toLowerCase();
  return !script.locations.length || script.locations.some((l) => l.toLowerCase() === key);
}

/** Published scripts written for this location (or for every location) in a month, with its town filled in. */
export function scriptsFor(settings: HubSettings, location: string, month: string): Script[] {
  const place = findLocation(settings, location);
  const scripts = settings.scripts.filter((s) => s.month === month && isFor(s, location));
  return place ? scripts.map((s) => fillScript(s, place)) : scripts;
}

/** Every month with scripts for this location, plus the current month, oldest first. */
export function monthsFor(settings: HubSettings, location: string): string[] {
  const months = settings.scripts.filter((s) => isFor(s, location)).map((s) => s.month);
  return [...new Set([...months, currentMonth()])].sort();
}

/** Where to link for a location's admin page. */
export function locationHref(name: string) {
  return `/admin/locations/${encodeURIComponent(name)}`;
}
