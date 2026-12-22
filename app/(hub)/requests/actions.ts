"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { today } from "@/lib/dates";
import { date, line, link, needed, pick, text } from "@/lib/form";
import { actAt, checkOurs } from "@/lib/place";
import { addRecord, changeRecord, SheetWriteError } from "@/lib/records";
import { REQUEST_KINDS, REQUEST_STATUSES } from "@/lib/request-kinds";
import { requirePermission } from "@/lib/session";

const PAGE = "/requests";

export async function askAction(form: FormData): Promise<SaveResult> {
  const { viewer, place, page } = await actAt("work", form, PAGE);
  return save(page, async () => {
    const neededBy = date(form, "neededBy", "The date you need it by");
    if (neededBy && neededBy < today()) throw new SheetWriteError("The date you need it by has already passed.");
    await addRecord("requests", {
      location: place.name,
      kind: pick(form, "kind", REQUEST_KINDS, "Something else"),
      title: needed(form, "title", "Say what you need in a few words.", 120),
      details: text(form, "details", 3000),
      link: link(form, "link"),
      neededBy,
      status: "New",
      createdOn: today(),
      createdBy: viewer.name,
      updatedOn: today(),
    });
    return "Sent to the marketing team. You'll see who picked it up here.";
  });
}

/** A location can add to a request, or take it back, until HQ closes it. */
export async function changeAskAction(form: FormData): Promise<SaveResult> {
  const { place, page } = await actAt("work", form, PAGE);
  return save(page, async () => {
    await changeRecord(
      "requests",
      field(form, "id"),
      (old) => {
        checkOurs(old, place);
        if (old.status === "Done" || old.status === "Declined") throw new SheetWriteError("That request is already closed. Send a new one instead.");
        return {
          title: needed(form, "title", "Say what you need in a few words.", 120),
          details: text(form, "details", 3000),
          neededBy: date(form, "neededBy", "The date you need it by"),
          link: link(form, "link"),
          // Answering HQ's question puts it back in their pile.
          status: old.status === "Waiting on you" ? "In progress" : old.status,
          updatedOn: today(),
        };
      },
      field(form, "ref"),
    );
    return "Saved. HQ sees the change.";
  });
}

export async function takeBackAction(form: FormData) {
  const { place, page } = await actAt("work", form, PAGE);
  await attempt(page, async () => {
    await changeRecord("requests", field(form, "id"), (old) => {
      checkOurs(old, place);
      return { status: "Declined", reply: old.reply || "Taken back by the location.", updatedOn: today() };
    });
    return "Took it back.";
  });
}

/** HQ sets the status, who has it, and what to tell the location. */
export async function answerAction(form: FormData): Promise<SaveResult> {
  await requirePermission("review");
  const back = field(form, "back");
  return save(/^\/requests(\?|$)/.test(back) ? back : PAGE, async () => {
    const status = pick(form, "status", REQUEST_STATUSES, "In progress");
    const request = await changeRecord("requests", field(form, "id"), { status, owner: line(form, "owner", 80), reply: text(form, "reply", 1500), updatedOn: today() }, field(form, "ref"));
    return `Saved "${request.title}".`;
  });
}
