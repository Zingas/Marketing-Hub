import type { Role } from "./permissions";

export type AssetKind = "image" | "video" | "pdf" | "design" | "document" | "font" | "other";

export interface Asset {
  id: string;
  name: string;
  kind: AssetKind;
  mimeType: string;
  ext: string;
  size: number | null;
  createdTime: string;
  modifiedTime: string;
  folderId: string;
  width?: number;
  height?: number;
  durationMs?: number;
  description?: string;
  /** Drive thumbnail URL. Requires the service account's token to fetch. */
  thumbnailLink?: string;
  /** Google Docs/Sheets/Slides files are exported to PDF on download. */
  googleNative: boolean;
  /** HQ's details (see lib/library-view.ts). `fileName` is what it's called in Drive. */
  fileName?: string;
  products?: string[];
  setting?: string;
  tags?: string[];
  /** The last day it's in the library. */
  ends?: string;
  /** An old wrap: only HQ can download it. */
  locked?: boolean;
}

export interface Folder {
  id: string;
  name: string;
  description?: string;
  parentId: string | null;
  folderIds: string[];
  assetIds: string[];
  /** Assets in this folder and every folder beneath it. */
  totalAssets: number;
}

export interface HubIndex {
  rootId: string;
  folders: Record<string, Folder>;
  assets: Record<string, Asset>;
  builtAt: number;
}

export interface HubLink {
  section: string;
  title: string;
  description: string;
  url: string;
  buttonLabel: string;
  /** Finds the record again when HQ edits it (see rowRef). */
  ref: string;
}

export interface Announcement {
  date: string;
  title: string;
  message: string;
  url?: string;
  /** Who it's for: "" (everyone), "Pre-launch", "Open", or one location's name. */
  audience: string;
  /** Stays the same when the announcement is edited, so reads stay attached. */
  id: string;
  ref: string;
}

export interface HubUser {
  email: string;
  name: string;
  location: string;
  role: Role;
  /** "Owner" or "Team", shown on the location page. */
  position: string;
}

export type LocationStatus = "Pre-launch" | "Open" | "Archived";

/** A row of the Locations tab. `name` is the key the Users and Scripts tabs refer to. */
export interface HubLocation {
  name: string;
  /** What follows "Hi, Zinga's of" on the location page. Falls back to the name. */
  displayName: string;
  /** "YYYY-MM-DD", or "" when not set. */
  launchDate: string;
  territory: string;
  status: LocationStatus;
  /** Fills in [town] in scripts. */
  town: string;
  /** Fills in [neighborhood] in scripts. "" when HQ hasn't set one. */
  neighborhood: string;
  /** How many territories the location bought, which sets its marketing minimum. 0 when not known. */
  territories: number;
}

/**
 * A row of a location's plan: the numbers and dates on a location's overview.
 *   stat       Label, Value, Note           a tile in the row at the top
 *   milestone  Date, Label                  a line under "Coming up"
 *   phase      Date (start), Label, Note    a segment of the year-one bar
 */
export interface PlanItem {
  location: string;
  kind: "stat" | "milestone" | "phase";
  date: string;
  label: string;
  value: string;
  note: string;
  ref: string;
}

export interface Script {
  /** Stable within a month: derived from the title. */
  id: string;
  /** "YYYY-MM" */
  month: string;
  title: string;
  /** What to say on camera. Line breaks are kept. */
  script: string;
  /** Shot list and filming tips, one per line. */
  notes: string[];
  /** e.g. "30 seconds" */
  length: string;
  exampleUrl?: string;
  /** The locations this script was written for. Empty means every location. */
  locations: string[];
  /** Drafts are only visible to HQ. */
  draft: boolean;
  /** The name of its upload folder. Kept when the title changes, so clips stay attached. */
  folder: string;
  ref: string;
}

export interface HubSettings {
  links: HubLink[];
  announcements: Announcement[];
  users: HubUser[];
  /** Published scripts. Franchisee pages only ever read these. */
  scripts: Script[];
  /** Published scripts and drafts together, for HQ's pages. */
  allScripts: Script[];
  locations: HubLocation[];
  plan: PlanItem[];
}

/** A file a franchisee uploaded for a script. */
export interface Upload {
  id: string;
  name: string;
  size: number | null;
  mimeType: string;
  createdTime: string;
  uploadedBy?: string;
  /** Set when someone at HQ has reviewed the clip. */
  review?: "approved" | "reshoot";
  reviewNote?: string;
  /** Someone on camera, or footage to cut away to. */
  clip?: ClipKind;
  /** Set on files from the job photo inbox, which aren't tied to a script. */
  job?: JobDetails;
}

export type ClipKind = "talking" | "broll";

/** What a location says about a photo or clip it sends without a script. */
export interface JobDetails {
  location: string;
  product: string;
  town: string;
  moment: string;
  /** Who ticked that the homeowner agreed. */
  consentBy: string;
}

/** A file in a location's private documents folder. */
export interface LocationDoc {
  id: string;
  name: string;
  mimeType: string;
  size: number | null;
  modifiedTime: string;
  pinned: boolean;
  hidden: boolean;
}

export interface Viewer {
  email: string;
  name: string;
  location: string;
  role: Role;
  /** The HQ admin who's really signed in, when they're viewing the hub as this person (lib/view-as.ts). */
  viewedBy?: { email: string; name: string };
}
