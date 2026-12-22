"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { EVENT_KINDS } from "@/lib/calendar";
import { date, needed, pick, text } from "@/lib/form";
import { pickedLocations } from "@/lib/place";
import { addRecord, changeRecord, dropRecord, SheetWriteError } from "@/lib/records";
import { requireAdmin } from "@/lib/session";

export async function saveEventAction(form: FormData): Promise<SaveResult> {
  await requireAdmin();
  return save("/calendar", async () => {
    const day = date(form, "date", "The first day");
    const end = date(form, "end", "The last day");
    if (!day) throw new SheetWriteError("Add the date.");
    if (end && end < day) throw new SheetWriteError("The last day is before the first one.");
    const event = {
      title: needed(form, "title", "Give it a name.", 120),
      kind: pick(form, "kind", EVENT_KINDS, "Something else"),
      date: day,
      end: end === day ? "" : end,
      locations: await pickedLocations(form),
      note: text(form, "note", 500),
    };
    const id = field(form, "id");
    if (id) await changeRecord("events", id, event, field(form, "ref"));
    else await addRecord("events", event);
    return `Saved ${event.title}.`;
  });
}

export async function removeEventAction(form: FormData) {
  await requireAdmin();
  await attempt("/calendar", async () => `Removed ${(await dropRecord("events", field(form, "id"))).title}.`);
}
