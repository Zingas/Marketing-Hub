// Who can do what. Every page, action and API route asks here, so a role means the same thing everywhere.

export const ROLES = ["admin", "reviewer", "editor", "franchisee", "manager", "viewer"] as const;
export type Role = (typeof ROLES)[number];

export type Permission =
  /** The hub itself: library, brand, calendar and the rest. Everyone but outside editors. */
  | "hub"
  /** HQ's settings: people, locations, scripts, minimums, emails. */
  | "hq"
  /** Approve clips and answer requests. */
  | "review"
  /** The editing board, approved clips and finished cuts. */
  | "editing"
  /** Look at any location, not only your own. */
  | "allLocations"
  /** Upload, send requests and keep the partner list for a location. */
  | "work"
  /** See a location's plan documents, budget, spend and results. */
  | "money"
  /** Change a location's go-to-market fund and actual spend. */
  | "moneyEdit";

const GRANTS: Record<Role, readonly Permission[]> = {
  admin: ["hub", "hq", "review", "editing", "allLocations", "work", "money", "moneyEdit"],
  reviewer: ["hub", "review", "editing", "allLocations"],
  editor: ["editing"],
  franchisee: ["hub", "work", "money", "moneyEdit"],
  manager: ["hub", "work"],
  viewer: ["hub", "money"],
};

export function can(person: { role: Role } | null | undefined, permission: Permission): boolean {
  return Boolean(person && GRANTS[person.role].includes(permission));
}

/** These people work across every location, so they don't need to belong to one. */
export function worksAcrossLocations(role: Role): boolean {
  return role === "admin" || role === "reviewer" || role === "editor";
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: "HQ admin",
  reviewer: "HQ reviewer",
  editor: "Video editor",
  franchisee: "Franchise owner",
  manager: "Location manager",
  viewer: "Read-only",
};

export const ROLE_HELP: Record<Role, string> = {
  admin: "Sees and changes everything, for every location.",
  reviewer: "Reviews clips, runs the editing board and answers requests for every location. No budgets, people or settings.",
  editor: "Only the editing board: approved clips from every location, and a place to upload finished videos.",
  franchisee: "Everything for their own location, including the budget.",
  manager: "Films, uploads, sends requests and keeps partners for one location. Can't see the budget, results or plan documents.",
  viewer: "Can look at one location, including the budget, but can't change anything.",
};

/** Reads the Role cell. Anything unrecognized gets the narrowest access a location's person can have. */
export function parseRole(raw: string | undefined): Role {
  const r = (raw ?? "").trim().toLowerCase();
  if (!r) return "franchisee"; // How rows looked before roles existed.
  return ROLES.find((x) => x === r) ?? "viewer";
}
