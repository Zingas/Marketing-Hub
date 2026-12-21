import "server-only";
import { config, isDemo } from "./config";
import { parseDate } from "./dates";
import { demoSettings } from "./demo";
import { googleJson } from "./google";
import { parseScripts } from "./scripts-parse";
import type { Announcement, HubLink, HubLocation, HubSettings, HubUser, LocationStatus, PlanItem } from "./types";

// The settings sheet's tabs. Row 1 of each is a header row and is skipped.
//   Links:          Section | Title | Description | URL | Button label
//   Announcements:  Date | Title | Message | Link (optional)
//   Users:          Email | Name | Location | Role (admin or franchisee) | Position (Owner or Team)
//   Scripts:        Month | Title | Script | Filming notes | Length | Example link | Location
//   Locations:      Location | Display name | Launch date | Territory | Status
//   Location plan:  Location | Kind (stat, milestone or phase) | Date | Label | Value | Note
export const TABS = {
  users: { title: "Users", headers: ["Email", "Name", "Location", "Role", "Position"] },
  scripts: { title: "Scripts", headers: ["Month", "Title", "Script", "Filming notes", "Length", "Example link", "Location"] },
  locations: { title: "Locations", headers: ["Location", "Display name", "Launch date", "Territory", "Status"] },
  plan: { title: "Location plan", headers: ["Location", "Kind", "Date", "Label", "Value", "Note"] },
} as const;

const RANGES = ["Links!A2:E", "Announcements!A2:D", `${TABS.users.title}!A2:E`];

type Rows = string[][];

const clean = (rows: Rows | undefined) => (rows ?? []).map((row) => row.map((c) => (c ?? "").trim()));

/** Optional tabs are read on their own, so a sheet without one still loads everything else. */
async function loadOptional(range: string): Promise<Rows> {
  try {
    const data = await googleJson<{ values?: Rows }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${config.settingsSheetId}/values/${encodeURIComponent(range)}`,
    );
    return clean(data.values);
  } catch (error) {
    // A missing tab is normal until someone adds it.
    if (!String(error).includes("Unable to parse range")) console.warn(`Couldn't read ${range} from the settings sheet:`, error);
    return [];
  }
}

export function parseStatus(raw: string | undefined): LocationStatus {
  const s = (raw ?? "").toLowerCase();
  if (s.startsWith("arch") || s.startsWith("clos")) return "Archived";
  if (s.startsWith("open")) return "Open";
  return "Pre-launch";
}

export function parseUsers(rows: Rows): HubUser[] {
  return rows
    .filter((r) => r[0]?.includes("@"))
    .map<HubUser>(([email, name, location, role, position]) => ({
      email: email.toLowerCase(),
      name: name ?? "",
      location: location ?? "",
      role: role?.toLowerCase() === "admin" ? "admin" : "franchisee",
      position: /owner/i.test(position ?? "") ? "Owner" : position ? "Team" : "",
    }));
}

export function parseLocations(rows: Rows): HubLocation[] {
  return rows
    .filter((r) => r[0])
    .map<HubLocation>(([name, displayName, launchDate, territory, status]) => ({
      name,
      displayName: displayName || name,
      launchDate: parseDate(launchDate),
      territory: territory ?? "",
      status: parseStatus(status),
    }));
}

export function parsePlan(rows: Rows): PlanItem[] {
  return rows
    .filter((r) => r[0] && r[1] && r[3])
    .flatMap<PlanItem>(([location, kind, date, label, value, note]) => {
      const k = kind.toLowerCase();
      if (k !== "stat" && k !== "milestone" && k !== "phase") return [];
      return [{ location, kind: k, date: parseDate(date), label, value: value ?? "", note: note ?? "" }];
    });
}

let cached: { at: number; settings: HubSettings } | null = null;

async function load(): Promise<HubSettings> {
  const params = new URLSearchParams();
  for (const r of RANGES) params.append("ranges", r);
  const [data, scripts, locations, plan] = await Promise.all([
    googleJson<{ valueRanges: { values?: Rows }[] }>(
      `https://sheets.googleapis.com/v4/spreadsheets/${config.settingsSheetId}/values:batchGet?${params}`,
    ),
    loadOptional(`${TABS.scripts.title}!A2:G`),
    loadOptional(`${TABS.locations.title}!A2:E`),
    loadOptional(`'${TABS.plan.title}'!A2:F`),
  ]);
  const [links, announcements, users] = data.valueRanges.map((r) => clean(r.values));

  return {
    links: links
      .filter((r) => r[1] && r[3])
      .map<HubLink>(([section, title, description, url, buttonLabel]) => ({
        section: section || "Links",
        title,
        description: description ?? "",
        url,
        buttonLabel: buttonLabel || `Open ${title}`,
      })),
    announcements: announcements
      .filter((r) => r[1])
      .map<Announcement>(([date, title, message, url]) => ({ date, title, message: message ?? "", url: url || undefined }))
      .sort((a, b) => Date.parse(b.date || "0") - Date.parse(a.date || "0")),
    users: parseUsers(users),
    scripts: parseScripts(scripts),
    locations: parseLocations(locations),
    plan: parsePlan(plan),
  };
}

const EMPTY: HubSettings = { links: [], announcements: [], users: [], scripts: [], locations: [], plan: [] };

export async function getSettings(): Promise<HubSettings> {
  if (isDemo) return demoSettings;
  if (!config.settingsSheetId) return EMPTY;
  if (cached && Date.now() - cached.at < config.cacheSeconds * 1000) return cached.settings;
  const settings = await load();
  cached = { at: Date.now(), settings };
  return settings;
}

/** Drops the cached copy, so the next read sees changes the hub just wrote. */
export function invalidateSettings() {
  cached = null;
}

/** Settings read fresh, for sign-in checks, so a newly added user can log in right away. */
export async function getSettingsFresh(): Promise<HubSettings> {
  invalidateSettings();
  return getSettings();
}
