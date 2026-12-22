"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { needed, text } from "@/lib/form";
import { autoOption, EMAIL_KINDS, readAddresses, sendHeld, type EmailKind } from "@/lib/outbox";
import { changeRecord, putRecord, SheetWriteError } from "@/lib/records";
import { requireAdmin } from "@/lib/session";

const PAGE = "/admin/emails";

/** Saves HQ's changes to an email, and sends it if they pressed Send. */
export async function emailAction(form: FormData): Promise<SaveResult> {
  await requireAdmin();
  const id = field(form, "id");
  return save(PAGE, async () => {
    const changed = await changeRecord(
      "outbox",
      id,
      (old) => {
        if (old.status !== "Waiting" && old.status !== "Failed") throw new SheetWriteError("That email was already sent or set aside. Reload the page.");
        return {
          to: readAddresses(text(form, "to", 1000)).join(", "),
          subject: needed(form, "subject", "Give the email a subject.", 150),
          body: text(form, "body", 8000),
        };
      },
      field(form, "ref"),
    );
    if (field(form, "op") !== "send") return "Saved. It's still waiting.";
    return `Sent to ${await sendHeld(id, changed.ref)}.`;
  });
}

export async function setAsideAction(form: FormData) {
  await requireAdmin();
  await attempt(PAGE, async () => {
    await changeRecord("outbox", field(form, "id"), (old) => {
      if (old.status !== "Waiting" && old.status !== "Failed") throw new SheetWriteError("That email was already sent.");
      return { status: "Set aside" };
    });
    return "Set aside. It won't go out.";
  });
}

/** Lets a kind of email go out without HQ pressing Send, or takes that back. */
export async function autoSendAction(form: FormData) {
  await requireAdmin();
  const kind = field(form, "kind") as EmailKind;
  await attempt(PAGE, async () => {
    if (!(kind in EMAIL_KINDS)) throw new SheetWriteError("There's no email like that.");
    const on = field(form, "on") === "yes";
    await putRecord("options", autoOption(kind), { value: on ? "yes" : "" });
    return on ? `${EMAIL_KINDS[kind]} emails now go out on their own.` : `${EMAIL_KINDS[kind]} emails wait for you again.`;
  });
}
