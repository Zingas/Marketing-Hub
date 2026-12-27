import { createHash } from "node:crypto";

// What HQ writes in the hub, one tab per kind of record. HQ edits them on the hub's own pages.
// They're tabs of a Google Sheet, with a header in row 1, until HQ moves them to the database
// (lib/records-home.ts). There each tab is a table (lib/db-tables.ts).

export interface Tab {
  title: string;
  headers: readonly string[];
  /** Kept in the hub's private records sheet instead of the settings sheet (see lib/tables.ts). */
  private?: boolean;
}

export const TABS = {
  links: { title: "Links", headers: ["Section", "Title", "Description", "URL", "Button label"] },
  announcements: { title: "Announcements", headers: ["Date", "Title", "Message", "Link", "Audience", "ID"] },
  users: { title: "Users", headers: ["Email", "Name", "Location", "Role", "Position"] },
  scripts: { title: "Scripts", headers: ["Month", "Title", "Script", "Filming notes", "Length", "Example link", "Location", "Status", "Folder"] },
  locations: { title: "Locations", headers: ["Location", "Display name", "Launch date", "Territory", "Status", "Town", "Neighborhood", "Territories"] },
  plan: { title: "Location plan", headers: ["Location", "Kind", "Date", "Label", "Value", "Note"] },
} as const satisfies Record<string, Tab>;

export type TabKey = keyof typeof TABS;

/** Trims every cell and fills in the ones Google leaves off the end of a row. */
export function normalizeRow(tab: Tab, row: readonly (string | undefined)[]): string[] {
  return tab.headers.map((_, i) => (row[i] ?? "").trim());
}

/**
 * Identifies a row by what's in it. Edits look the row up again by this, so if someone else
 * changed or removed it in the meantime the save is refused instead of hitting the wrong row.
 */
export function rowRef(tab: Tab, row: readonly (string | undefined)[]): string {
  return createHash("sha256").update(JSON.stringify(normalizeRow(tab, row))).digest("hex").slice(0, 20);
}
