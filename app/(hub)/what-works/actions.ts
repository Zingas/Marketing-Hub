"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { today } from "@/lib/dates";
import { link, needed, pick, text } from "@/lib/form";
import { findLocation } from "@/lib/locations";
import { addRecord, changeRecord, dropRecord, getRecordsFresh, SheetWriteError } from "@/lib/records";
import { requireAdmin } from "@/lib/session";
import { getSettingsFresh } from "@/lib/settings";
import { WINNER_KINDS } from "@/lib/winners";

export async function saveWinnerAction(form: FormData): Promise<SaveResult> {
  await requireAdmin();
  return save("/what-works", async () => {
    const video = field(form, "video");
    const found = video ? (await getRecordsFresh()).videos.find((v) => v.id === video) : undefined;
    if (video && !found?.file) throw new SheetWriteError("That video isn't finished yet.");
    const place = findLocation(await getSettingsFresh(), found?.location ?? field(form, "location"));
    const winner = {
      kind: found ? "Video" : pick(form, "kind", WINNER_KINDS, "Offer"),
      title: needed(form, "title", "Give it a name.", 120),
      location: place?.name ?? "",
      why: needed(form, "why", "Say why it worked, with a number if you have one.", 600),
      how: text(form, "how", 1500),
      link: link(form, "link"),
      video: found?.id ?? "",
    };
    const id = field(form, "id");
    if (id) await changeRecord("winners", id, winner, field(form, "ref"));
    else await addRecord("winners", { ...winner, addedOn: today() });
    return `Saved ${winner.title}. Every location can see it.`;
  });
}

export async function removeWinnerAction(form: FormData) {
  await requireAdmin();
  await attempt("/what-works", async () => `Removed ${(await dropRecord("winners", field(form, "id"))).title}.`);
}
