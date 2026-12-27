import "server-only";
import { config, isDemo } from "./config";
import { parseDate } from "./dates";
import { databaseConnected } from "./db";
import { dbTabs } from "./db-store";
import { demoTab } from "./demo-sheet";
import { googleJson } from "./google";
import { slugify } from "./months";
import { parseRole } from "./permissions";
import { recordsHome } from "./records-home";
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
      role: parseRole(role),
      position: /owner/i.test(position ?? "") ? "Owner" : position ? "Team" : "",
    }));
}

export function parseLocations(rows: Rows): HubLocation[] {
  return rows
    .filter((r) => r[0])
    .map<HubLocation>(([name, displayName, launchDate, territory, status, town, neighborhood, territories]) => ({
      name,
      displayName: displayName || name,
      launchDate: parseDate(launchDate),
      territory: territory ?? "",
      status: parseStatus(status),
      town: town || townOf(name),
      neighborhood: neighborhood ?? "",
      territories: territoryCount(territories || territory),
    }));
}

/** "Vero Beach, FL" → "Vero Beach" */
export function townOf(name: string): string {
  return name.split(",")[0].trim();
}

/** Reads "2" or "2 territories · 18 ZIPs". 0 when there's no count. */
export function territoryCount(raw: string | undefined): number {
  const text = (raw ?? "").trim();
  const n = Number(text.match(/^\d+$/)?.[0] ?? text.match(/(\d+)\s+territor/i)?.[1] ?? 0);
  return n > 0 && n <= 50 ? n : 0;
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
      const [date, title, message, url, audience, id] = row;
      return {
        date: parseDate(date),
        title,
        message: message ?? "",
        url: url || undefined,
        audience: audience ?? "",
        // Announcements from before ids existed are known by their date and title.
        id: id || `${parseDate(date)}-${slugify(title)}`,
        ref: rowRef(TABS.announcements, row),
      };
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
let titles: { at: number; names: Map<string, number> } | null = null;

/** The tabs that exist, with how many columns each has. */
async function tabTitles(): Promise<Map<string, number>> {
  if (titles && Date.now() - titles.at < TITLES_MS) return titles.names;
  const meta = await googleJson<{ sheets: { properties: { title: string; gridProperties: { columnCount: number } } }[] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${config.settingsSheetId}?fields=sheets.properties(title,gridProperties.columnCount)`,
  );
  titles = { at: Date.now(), names: new Map(meta.sheets.map((s) => [s.properties.title, s.properties.gridProperties.columnCount])) };
  return titles.names;
}

const byKey = (rows: (k: TabKey, i: number) => Rows | undefined) => Object.fromEntries(KEYS.map((k, i) => [k, clean(rows(k, i))])) as Record<TabKey, Rows>;

interface Loaded {
  settings: HubSettings;
  fromDatabase: boolean;
}

async function load(): Promise<Loaded> {
  if (isDemo) return { settings: parseAll(byKey((k) => demoTab(TABS[k]))), fromDatabase: false };
  if ((await recordsHome()) !== "database") return { settings: parseAll(await settingsSheetRows()), fromDatabase: false };
  const tabs = await dbTabs(KEYS.map((k) => TABS[k]));
  return { settings: parseAll(byKey((_, i) => tabs[i])), fromDatabase: true };
}

/** Reads every tab of the settings sheet that exists in one request. The hub makes a missing tab the first time it saves to it. */
export async function settingsSheetRows(): Promise<Record<TabKey, Rows>> {
  const rows = byKey(() => []);
  if (!config.settingsSheetId) return rows;
  const names = await tabTitles();
  const present = KEYS.filter((k) => names.has(TABS[k].title));
  if (!present.length) return rows;
  const params = new URLSearchParams();
  for (const k of present) {
    const tab: Tab = TABS[k];
    // Google refuses a range wider than the tab, and older tabs may not have the newest columns yet.
    params.append("ranges", `'${tab.title}'!A2:${String.fromCharCode(64 + Math.min(tab.headers.length, names.get(tab.title)!))}`);
  }
  const data = await googleJson<{ valueRanges: { values?: Rows }[] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${config.settingsSheetId}/values:batchGet?${params}`,
  );
  present.forEach((k, i) => (rows[k] = clean(data.valueRanges[i].values)));
  return rows;
}

const EMPTY: HubSettings = { links: [], announcements: [], users: [], scripts: [], allScripts: [], locations: [], plan: [] };

/** Google limits how often the sheet can be read. The database doesn't, so its copy is only kept for a moment. */
const NEAR_LIVE_MS = 3_000;

let cached: (Loaded & { at: number }) | null = null;
let loading: Promise<HubSettings> | null = null;

export async function getSettings(maxAgeMs = config.cacheSeconds * 1000): Promise<HubSettings> {
  if (isDemo) return (await load()).settings;
  if (!config.settingsSheetId && !databaseConnected()) return EMPTY;
  if (cached && Date.now() - cached.at < (cached.fromDatabase ? Math.min(maxAgeMs, NEAR_LIVE_MS) : maxAgeMs)) return cached.settings;
  if (loading) return loading;
  const mine = load().then(
    (copy) => {
      // Skip caching if something was saved while this was loading.
      if (loading === mine) {
        cached = { ...copy, at: Date.now() };
        loading = null;
      }
      return copy.settings;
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
  return getSettings(NEAR_LIVE_MS);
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
