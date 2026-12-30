"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { today } from "@/lib/dates";
import { date, line, link, needed, pick, text } from "@/lib/form";
import { FIRST_RESPONDER } from "@/lib/outbox";
import { can } from "@/lib/permissions";
import { actAt, checkOurs } from "@/lib/place";
import { changeRecord, putRecord, SheetWriteError } from "@/lib/records";
import { REQUEST_KINDS, REQUEST_STATUSES } from "@/lib/request-kinds";
import { addToRequest, answerRequest, sendRequest } from "@/lib/requests";
import { requireAdmin, requirePermission } from "@/lib/session";
import { getSettingsFresh } from "@/lib/settings";

const PAGE = "/requests";

export async function askAction(form: FormData): Promise<SaveResult> {
  const { viewer, place, page } = await actAt("work", form, PAGE);
  return save(page, async () => {
    const neededBy = date(form, "neededBy", "The date you need it by");
    if (neededBy && neededBy < today()) throw new SheetWriteError("The date you need it by has already passed.");
    await sendRequest(viewer, place.name, {
      kind: pick(form, "kind", REQUEST_KINDS, "Something else"),
      title: needed(form, "title", "Say what you need in a few words.", 120),
      details: text(form, "details", 3000),
      link: link(form, "link"),
      neededBy,
    });
    return "Sent to the marketing team. The answer will show up here.";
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
          ...(old.status === "Waiting on you" ? { status: "In progress", waitingSince: new Date().toISOString() } : {}),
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
      return { status: "Declined", reply: old.reply || "Taken back by the location.", waitingSince: "", updatedOn: today() };
    });
    return "Took it back.";
  });
}

/** A location writes back on something it sent. */
export async function messageAction(form: FormData): Promise<SaveResult> {
  const { viewer, place, page } = await actAt("work", form, PAGE);
  return save(page, async () => {
    await addToRequest(viewer, field(form, "id"), text(form, "message", 3000), (old) => checkOurs(old, place));
    return "Sent to the marketing team.";
  });
}

/** Picks who gets new questions first. */
export async function firstResponderAction(form: FormData) {
  await requireAdmin();
  await attempt(PAGE, async () => {
    const email = field(form, "email");
    const person = (await getSettingsFresh()).users.find((u) => u.email === email && can(u, "review"));
    if (email && !person) throw new SheetWriteError("That person can't answer requests. Make them an HQ admin or reviewer on the People page first.");
    await putRecord("options", FIRST_RESPONDER, { value: email });
    return person ? `New questions go to ${person.name || person.email} first.` : "New questions wait for anyone on the team to pick them up.";
  });
}

/** HQ sets the status, who has it, and what to tell the location. */
export async function answerAction(form: FormData): Promise<SaveResult> {
  const viewer = await requirePermission("review");
  const back = field(form, "back");
  return save(/^\/requests(\?|$)/.test(back) ? back : PAGE, async () => {
    const status = pick(form, "status", REQUEST_STATUSES, "In progress");
    const request = await answerRequest(viewer, field(form, "id"), { status, owner: line(form, "owner", 80), text: text(form, "reply", 3000), cozee: link(form, "cozee") }, field(form, "ref"));
    return `Saved "${request.title}".`;
  });
}
