"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { date, money, needed, text } from "@/lib/form";
import { findLocation } from "@/lib/locations";
import { addRecord, changeRecord, dropRecord, SheetWriteError } from "@/lib/records";
import { requireAdmin } from "@/lib/session";
import { getSettingsFresh } from "@/lib/settings";

const PAGE = "/shared-fund";

export async function saveEntryAction(form: FormData): Promise<SaveResult> {
  await requireAdmin();
  return save(PAGE, async () => {
    const kind = field(form, "kind") === "Out" ? "Out" : "In";
    const amount = money(form, "amount", "The amount");
    if (!amount || Number(amount) === 0) throw new SheetWriteError("Add the amount.");
    const day = date(form, "date");
    if (!day) throw new SheetWriteError("Add the date.");
    const place = findLocation(await getSettingsFresh(), field(form, "location"));
    if (kind === "In" && !place) throw new SheetWriteError("Say which location the money came from.");
    const entry = {
      kind,
      amount,
      date: day,
      location: kind === "In" ? place!.name : "",
      what: needed(form, "what", kind === "In" ? "Say what it was, like Third quarter contribution." : "Say what it paid for.", 150),
      note: text(form, "note", 500),
    };
    const id = field(form, "id");
    if (id) await changeRecord("ledger", id, entry, field(form, "ref"));
    else await addRecord("ledger", entry);
    return kind === "In" ? `Saved the contribution from ${place!.displayName}.` : `Saved ${entry.what}.`;
  });
}

export async function removeEntryAction(form: FormData) {
  await requireAdmin();
  await attempt(PAGE, async () => `Removed ${(await dropRecord("ledger", field(form, "id"))).what}.`);
}
