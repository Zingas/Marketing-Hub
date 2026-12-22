import "server-only";
import { config } from "./config";
import { isArchived } from "./locations";
import { worksAcrossLocations } from "./permissions";
import type { HubSettings, Viewer } from "./types";

/**
 * Who may use the hub: anyone listed on the Users tab of the settings sheet,
 * anyone in HUB_ADMIN_EMAILS, and anyone with an email at a domain in HUB_ALLOWED_DOMAINS.
 * People at an archived location are locked out, unless they work across every location.
 */
export function resolveAccess(email: string, settings: HubSettings): Viewer | null {
  const e = email.toLowerCase();
  const user = settings.users.find((u) => u.email === e);
  const domain = e.split("@")[1] ?? "";
  const admin = config.adminEmails.includes(e) || user?.role === "admin";
  if (!admin && !user && !config.allowedDomains.includes(domain)) return null;
  // Someone at an allowed domain who isn't listed can look around, and nothing more.
  const role = admin ? "admin" : (user?.role ?? "viewer");
  if (!worksAcrossLocations(role) && user?.location && isArchived(settings, user.location)) return null;
  return {
    email: e,
    name: user?.name ?? "",
    location: user?.location ?? "",
    role,
  };
}
