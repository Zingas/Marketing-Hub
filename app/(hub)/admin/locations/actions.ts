"use server";

import { attempt, back, field, friendlyError, save, type SaveResult } from "@/lib/admin-action";
import { savePlanItem } from "@/lib/content-admin";
import { listDocs, setDocFlag, trashDoc } from "@/lib/location-files";
import { addPerson, createLocation, readLocationForm, removePerson, saveLocation, setPosition, setStatus, SheetWriteError } from "@/lib/location-admin";
import { findLocation, locationHref } from "@/lib/locations";
import { requireAdmin } from "@/lib/session";
import { getSettingsFresh } from "@/lib/settings";
import { removeRecord } from "@/lib/sheet-write";
import { TABS } from "@/lib/tabs";

// Server actions for the admin Locations pages. Each one checks the person is HQ, makes
// the change, then reloads the page with a short note saying what happened.

async function locationFrom(form: FormData) {
  await requireAdmin();
  const name = field(form, "location");
  const location = findLocation(await getSettingsFresh(), name);
  if (!location) back("/admin/locations", "error", "That location doesn't exist anymore.");
  return location;
}

export async function createLocationAction(form: FormData) {
  await requireAdmin();
  const parsed = readLocationForm(form, field(form, "name"));
  if (typeof parsed === "string") back("/admin/locations/new", "error", parsed);
  try {
    await createLocation(parsed);
  } catch (error) {
    back("/admin/locations/new", "error", friendlyError(error));
  }
  back(locationHref(parsed.name), "notice", `Added ${parsed.displayName}. Next, add the people who should see it.`);
}

export async function saveDetailsAction(form: FormData) {
  const location = await locationFrom(form);
  const href = locationHref(location.name);
  const parsed = readLocationForm(form, location.name);
  if (typeof parsed === "string") back(href, "error", parsed);
  await attempt(href, async () => {
    await saveLocation(parsed);
    return "Saved the location details.";
  });
}

export async function setStatusAction(form: FormData) {
  const location = await locationFrom(form);
  const status = field(form, "status") === "Archived" ? "Archived" : location.launchDate && location.launchDate <= new Date().toISOString().slice(0, 10) ? "Open" : "Pre-launch";
  await attempt(locationHref(location.name), async () => {
    await setStatus(location.name, status);
    return status === "Archived" ? `Archived ${location.displayName}. Its people can't sign in until it's restored.` : `Restored ${location.displayName}.`;
  });
}

export async function addPersonAction(form: FormData) {
  const location = await locationFrom(form);
  await attempt(locationHref(location.name), () =>
    addPerson(location.name, { email: field(form, "email"), name: field(form, "personName"), position: field(form, "position"), role: field(form, "role") }),
  );
}

export async function setPositionAction(form: FormData) {
  const location = await locationFrom(form);
  await attempt(locationHref(location.name), async () => {
    await setPosition(field(form, "email"), field(form, "position"));
    return "Updated.";
  });
}

export async function removePersonAction(form: FormData) {
  const location = await locationFrom(form);
  const email = field(form, "email");
  await attempt(locationHref(location.name), async () => {
    await removePerson(location.name, email);
    return `${email} no longer has access to ${location.displayName}.`;
  });
}

/** Adds or changes one number, milestone or phase on the location's page. */
export async function planAction(form: FormData): Promise<SaveResult> {
  const location = await locationFrom(form);
  const ref = field(form, "ref");
  return save(`${locationHref(location.name)}#plan`, async () => {
    await savePlanItem(ref, {
      location: location.name,
      kind: field(form, "kind"),
      date: field(form, "date"),
      label: field(form, "label"),
      value: field(form, "value"),
      note: field(form, "note"),
    });
    return ref ? "Saved the change to the plan." : "Added it to the plan.";
  });
}

export async function removePlanAction(form: FormData) {
  const location = await locationFrom(form);
  await attempt(`${locationHref(location.name)}#plan`, async () => {
    await removeRecord(TABS.plan, field(form, "ref"));
    return "Removed it from the plan.";
  });
}

export async function docAction(form: FormData) {
  const location = await locationFrom(form);
  const fileId = field(form, "file");
  const op = field(form, "op");
  await attempt(locationHref(location.name), async () => {
    if (op === "remove-shelf") {
      if (!(await trashDoc(location.name, fileId, "shelf"))) throw new SheetWriteError("That file isn't one of this location's files anymore.");
      return "Removed the file from this location. It's in the trash in Google Drive.";
    }
    const ok =
      op === "remove"
        ? await trashDoc(location.name, fileId)
        : op === "pin" || op === "unpin"
          ? await pinOnly(location.name, fileId, op === "pin")
          : op === "hide" || op === "show"
            ? await setDocFlag(location.name, fileId, "hidden", op === "hide")
            : false;
    if (!ok) throw new SheetWriteError("That document isn't in this location's folder anymore.");
    return op === "remove" ? "Moved the document to the trash in Google Drive." : op === "pin" ? "Pinned. It's now the plan shown at the top of the location page." : "Updated.";
  });
}

/** Only one document is pinned at a time: it's the plan shown at the top of the location page. */
async function pinOnly(location: string, fileId: string, on: boolean) {
  if (on) {
    for (const d of await listDocs(location, true)) {
      if (d.pinned && d.id !== fileId) await setDocFlag(location, d.id, "pinned", false);
    }
  }
  return setDocFlag(location, fileId, "pinned", on);
}
