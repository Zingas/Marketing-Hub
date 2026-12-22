import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";
import { resolveAccess } from "./access";
import { config, isDemo } from "./config";
import { can, parseRole, type Permission, type Role } from "./permissions";
import { getSettings } from "./settings";
import type { Viewer } from "./types";

/** Demo mode has one made-up person per role. The banner at the top of the page switches between them. */
export const DEMO_ROLE_COOKIE = "hub_demo_role";
const DEMO_VIEWERS: Record<Role, Viewer> = {
  admin: { email: "demo@zingashome.com", name: "Alex Rivera", location: "Vero Beach, FL", role: "admin" },
  reviewer: { email: "reviewer@example.com", name: "Riley Brooks", location: "", role: "reviewer" },
  editor: { email: "editor@example.com", name: "Morgan Ellis", location: "", role: "editor" },
  franchisee: { email: "owner.verobeach@example.com", name: "Taylor Quinn", location: "Vero Beach, FL", role: "franchisee" },
  manager: { email: "office.verobeach@example.com", name: "Casey Morgan", location: "Vero Beach, FL", role: "manager" },
  viewer: { email: "partner.nashville@example.com", name: "Drew Patel", location: "Nashville, TN", role: "viewer" },
};

/**
 * The signed-in person, or null. Access is re-checked against the settings sheet on every
 * request, so removing someone on the People page locks them out within the cache window.
 * Pages call this before loading any data: Next renders layouts and pages in parallel,
 * so the layout's check alone wouldn't stop a signed-out request from reading Drive.
 */
export const getViewer = cache(async function getViewer(): Promise<Viewer | null> {
  if (isDemo) return DEMO_VIEWERS[parseRole((await cookies()).get(DEMO_ROLE_COOKIE)?.value || "admin")];
  if (!config.authConfigured) {
    throw new Error("Google sign-in is not configured. Set AUTH_SECRET, AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET (README → Setup).");
  }
  const session = await auth();
  const email = session?.user?.email;
  if (!email) return null;
  const viewer = resolveAccess(email, await getSettings());
  if (!viewer) return null;
  return { ...viewer, name: viewer.name || session.user?.name || email.split("@")[0] };
});

/** Where each person starts. Video editors only have the editing board. */
export function homeFor(viewer: Viewer): string {
  return can(viewer, "hub") ? "/" : "/editing";
}

/** The signed-in person, if they're allowed. Otherwise sends them to sign in, or to their own start page. */
export async function requirePermission(permission: Permission): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (!can(viewer, permission)) redirect(homeFor(viewer));
  return viewer;
}

export function requireViewer(): Promise<Viewer> {
  return requirePermission("hub");
}

export function requireAdmin(): Promise<Viewer> {
  return requirePermission("hq");
}

export function firstName(viewer: Viewer): string {
  return viewer.name.split(/\s+/)[0] ?? viewer.name;
}
