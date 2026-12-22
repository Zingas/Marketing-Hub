import { readItem } from "./fund";
import { planFor } from "./locations";
import { sameName, splitList } from "./names";
import { can } from "./permissions";
import type { Records } from "./tables";
import type { HubLocation, HubSettings, Viewer } from "./types";

// Everything with a date, in one list: HQ's events, each location's plan, videos, requests and
// what's chosen in its go-to-market fund.

export const EVENT_KINDS = ["Filming", "Campaign", "Home show", "Print deadline", "Something else"] as const;
export type CalendarKind = (typeof EVENT_KINDS)[number] | "Plan" | "Video due" | "Request" | "Fund";

export interface CalendarItem {
  key: string;
  date: string;
  /** Same as `date` for one-day things. */
  end: string;
  title: string;
  kind: CalendarKind;
  /** Location names it's for. Empty means everyone. */
  locations: string[];
  note?: string;
  href?: string;
  /** Set on HQ's own events, which can be edited. */
  event?: string;
}

/** What one person sees. `place` null means every location, for HQ. */
export function calendarFor(viewer: Viewer, settings: HubSettings, records: Records, place: HubLocation | null): CalendarItem[] {
  const places = place ? [place] : settings.locations.filter((l) => l.status !== "Archived");
  const here = (location: string) => places.some((p) => sameName(p.name, location));
  const across = can(viewer, "allLocations");
  const at = (path: string, location: string) => (across ? `${path}?location=${encodeURIComponent(location)}` : path);

  const items: CalendarItem[] = [];
  for (const e of records.events) {
    const locations = splitList(e.locations);
    if (!e.date || (locations.length && !locations.some(here))) continue;
    const kind = EVENT_KINDS.find((k) => k === e.kind) ?? "Something else";
    items.push({ key: `e-${e.id}`, date: e.date, end: e.end > e.date ? e.end : e.date, title: e.title, kind, locations, note: e.note, event: e.id });
  }
  for (const p of places) {
    for (const m of planFor(settings, p.name).milestones) items.push({ key: `p-${m.ref}`, date: m.date, end: m.date, title: m.label, kind: "Plan", locations: [p.name] });
  }
  for (const v of records.videos) {
    if (!v.due || !here(v.location) || (v.stage !== "Approved" && v.stage !== "Editing")) continue;
    // Editing dates are HQ's to keep; the location hears when it's ready.
    if (!can(viewer, "editing")) continue;
    items.push({ key: `v-${v.id}`, date: v.due, end: v.due, title: v.title, kind: "Video due", locations: [v.location], href: `/editing/${encodeURIComponent(v.id)}` });
  }
  for (const r of records.requests) {
    if (!r.neededBy || !here(r.location) || r.status === "Done" || r.status === "Declined") continue;
    items.push({ key: `r-${r.id}`, date: r.neededBy, end: r.neededBy, title: r.title, kind: "Request", locations: [r.location], href: at("/requests", r.location) });
  }
  if (can(viewer, "money")) {
    for (const f of records.fund) {
      if (!f.start || !here(f.location) || !readItem(f, "").chosen) continue;
      items.push({ key: `f-${f.id}`, date: f.start, end: f.start, title: `${f.name} starts`, kind: "Fund", locations: [f.location], href: at("/fund", f.location) });
    }
  }
  return items.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
