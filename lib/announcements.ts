import type { Rec } from "./tables";
import type { Announcement, HubLocation, HubSettings, Viewer } from "./types";
import { can } from "./permissions";

// Who each announcement is for, and who has said they read it.

/** The announcements a location gets: everyone's, its stage's and its own. */
export function newsFor(settings: Pick<HubSettings, "announcements">, place: Pick<HubLocation, "name" | "status"> | null): Announcement[] {
  return settings.announcements.filter((a) => isForPlace(a, place));
}

export function isForPlace(a: Pick<Announcement, "audience">, place: Pick<HubLocation, "name" | "status"> | null): boolean {
  if (!a.audience) return true;
  if (!place) return false;
  if (a.audience === "Pre-launch" || a.audience === "Open") return place.status === a.audience;
  return a.audience.toLowerCase() === place.name.toLowerCase();
}

/** People who should read it: everyone at the locations it's for, leaving out HQ and outside editors. */
export function readersOf(settings: HubSettings, a: Announcement): { name: string; email: string; location: string }[] {
  return settings.users
    .filter((u) => can(u, "hub") && !can(u, "allLocations") && u.location)
    .filter((u) => {
      const place = settings.locations.find((l) => l.name.toLowerCase() === u.location.toLowerCase()) ?? { name: u.location, status: "Pre-launch" as const };
      return place.status !== "Archived" && isForPlace(a, place);
    })
    .map((u) => ({ name: u.name || u.email, email: u.email, location: u.location }));
}

export const readId = (announcement: string, email: string) => `${announcement}/${email.toLowerCase()}`;

export function hasRead(reads: Rec<"reads">[], announcement: string, viewer: Pick<Viewer, "email">): boolean {
  const id = readId(announcement, viewer.email);
  return reads.some((r) => r.id === id);
}

export function audienceLabel(audience: string, locations: HubLocation[]): string {
  if (!audience) return "Every location";
  if (audience === "Pre-launch") return "Locations getting ready to launch";
  if (audience === "Open") return "Open locations";
  return locations.find((l) => l.name.toLowerCase() === audience.toLowerCase())?.displayName ?? audience;
}
