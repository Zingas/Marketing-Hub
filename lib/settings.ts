import "server-only";
import { config, isDemo } from "./config";
import { parseDate } from "./dates";
import { demoTab } from "./demo-sheet";
import { googleJson } from "./google";
import { parseScripts } from "./scripts-parse";
import { rowRef, TABS, type Tab, type TabKey } from "./tabs";
import type { Announcement, HubLink, HubLocation, HubSettings, HubUser, LocationStatus, PlanItem } from "./types";

type Rows = string[][];

const clean = (rows: Rows | undefined) => (rows ?? []).map((row) => row.map((c) => (c ?? "").trim()));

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
      return [{ location, kind: k, date: parseDate(date), label, value: value ?? "", note: note ?? "", ref: rowRef(TABS.plan, [location, kind, date, label, value, note]) }];
    });
}

export function parseLinks(rows: Rows): HubLink[] {
  return rows
    .filter((r) => r[1] && r[3])
    .map<HubLink>((row) => {
      const [section, title, description, url, buttonLabel] = row;
      return {
        section: section || "Links",
        title,
        description: description ?? "",
        url,
        buttonLabel: buttonLabel || `Open ${title}`,
        ref: rowRef(TABS.links, row),
      };
    });
}

export function parseAnnouncements(rows: Rows): Announcement[] {
  return rows
    .filter((r) => r[1])
    .map<Announcement>((row) => {
      const [date, title, message, url] = row;
      return { date: parseDate(date), title, message: message ?? "", url: url || undefined, ref: rowRef(TABS.announcements, row) };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

function parseAll(rows: Record<TabKey, Rows>): HubSettings {
  const scripts = parseScripts(rows.scripts);
  return {
    links: parseLinks(rows.links),
    announcements: parseAnnouncements(rows.announcements),
    users: parseUsers(rows.users),
    scripts: scripts.filter((s) => !s.draft),
    allScripts: scripts,
    locations: parseLocations(rows.locations),
    plan: parsePlan(rows.plan),
  };
}

const KEYS = Object.keys(TABS) as TabKey[];
const TITLES_MS = 60_000;
let titles: { at: number; names: Set<string> } | null = null;

async function tabTitles(): Promise<Set<string>> {
  if (titles && Date.now() - titles.at < TITLES_MS) return titles.names;
  const meta = await googleJson<{ sheets: { properties: { title: string } }[] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${config.settingsSheetId}?fields=sheets.properties.title`,
  );
  titles = { at: Date.now(), names: new Set(meta.sheets.map((s) => s.properties.title)) };
  return titles.names;
}

/** Reads every tab that exists in one request. The hub makes a missing tab the first time it saves to it. */
async function load(): Promise<HubSettings> {
  const rows = Object.fromEntries(KEYS.map((k) => [k, [] as Rows])) as Record<TabKey, Rows>;
  if (isDemo) {
    for (const k of KEYS) rows[k] = clean(demoTab(TABS[k]));
    return parseAll(rows);
  }
  const names = await tabTitles();
  const present = KEYS.filter((k) => names.has(TABS[k].title));
  if (!present.length) return parseAll(rows);
  const params = new URLSearchParams();
  for (const k of present) {
    const tab: Tab = TABS[k];
    params.append("ranges", `'${tab.title}'!A2:${String.fromCharCode(64 + tab.headers.length)}`);
  }
  const data = await googleJson<{ valueRanges: { values?: Rows }[] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${config.settingsSheetId}/values:batchGet?${params}`,
  );
  present.forEach((k, i) => (rows[k] = clean(data.valueRanges[i].values)));
  return parseAll(rows);
}

const EMPTY: HubSettings = { links: [], announcements: [], users: [], scripts: [], allScripts: [], locations: [], plan: [] };

let cached: { at: number; settings: HubSettings } | null = null;
let loading: Promise<HubSettings> | null = null;

export async function getSettings(maxAgeMs = config.cacheSeconds * 1000): Promise<HubSettings> {
  if (isDemo) return load();
  if (!config.settingsSheetId) return EMPTY;
  if (cached && Date.now() - cached.at < maxAgeMs) return cached.settings;
  if (loading) return loading;
  const mine = load().then(
    (settings) => {
      // Skip caching if something was saved while this was loading.
      if (loading === mine) {
        cached = { at: Date.now(), settings };
        loading = null;
      }
      return settings;
    },
    (error) => {
      if (loading === mine) loading = null;
      titles = null;
      throw error;
    },
  );
  loading = mine;
  return mine;
}

/**
 * For HQ's pages. The hub runs as several copies, each with its own cache, so HQ gets a
 * near-live read: a change saved through one copy shows on the next page whichever copy serves it.
 */
export function getSettingsForAdmin(): Promise<HubSettings> {
  return getSettings(3_000);
}

/** Drops the cached copy, so the next read sees changes the hub just wrote. */
export function invalidateSettings() {
  cached = null;
  loading = null;
  titles = null;
}

/** Settings read fresh, for sign-in checks, so a newly added user can log in right away. */
export async function getSettingsFresh(): Promise<HubSettings> {
  invalidateSettings();
  return getSettings();
}
