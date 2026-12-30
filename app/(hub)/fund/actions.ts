"use server";

import { revalidatePath } from "next/cache";
import { attempt, field, friendlyError, save, type SaveResult } from "@/lib/admin-action";
import { date, line, link, money, needed, pick, text, whole } from "@/lib/form";
import { BILLING, FUND_KINDS } from "@/lib/fund";
import { can } from "@/lib/permissions";
import { actAt, checkOurs } from "@/lib/place";
import { addRecord, changeRecord, dropRecord, SheetWriteError } from "@/lib/records";
import type { Viewer } from "@/lib/types";

const PAGE = "/fund";

function itemFrom(form: FormData, viewer: Viewer) {
  const billing = pick(form, "billing", BILLING, "One time");
  const cost = money(form, "cost", "The cost");
  if (!cost) throw new SheetWriteError("Add what it costs. A quote or a good guess is fine.");
  const months = billing === "Every month" ? whole(form, "months", "The number of months", 60) : "";
  if (billing === "Every month" && !Number(months)) throw new SheetWriteError("Say how many months you'd pay for it.");
  const signedOn = date(form, "signedOn", "The day it was signed");
  return {
    // A signed agreement is a commitment, so it always counts as chosen.
    ...(signedOn ? { chosen: "yes" } : {}),
    signedOn,
    agreement: link(form, "agreement"),
    name: needed(form, "name", "Give it a name, like the team or the magazine.", 120),
    kind: pick(form, "kind", FUND_KINDS, "Something else"),
    cost,
    billing,
    months,
    start: date(form, "start", "The start date"),
    contact: line(form, "contact", 200),
    note: text(form, "note", 1000),
    // Only HQ decides what counts toward the franchise agreement's minimum.
    ...(can(viewer, "hq") ? { counts: field(form, "counts") === "no" ? "no" : "", hqNote: text(form, "hqNote", 1000) } : {}),
  };
}

export async function saveItemAction(form: FormData): Promise<SaveResult> {
  const { viewer, place, page } = await actAt("moneyEdit", form, PAGE);
  return save(page, async () => {
    const item = itemFrom(form, viewer);
    const id = field(form, "id");
    if (id) {
      await changeRecord(
        "fund",
        id,
        (old) => {
          checkOurs(old, place);
          return item;
        },
        field(form, "ref"),
      );
      return `Saved ${item.name}.`;
    }
    const chosen = item.signedOn || field(form, "chosen") === "yes" ? "yes" : "";
    await addRecord("fund", { ...item, chosen, location: place.name, addedBy: viewer.name });
    return chosen ? `Added ${item.name} and counted it.` : `Added ${item.name}. Check it when you decide to do it.`;
  });
}

/** The checkbox beside each option. The page has already moved the total, so this only reports problems. */
export async function chooseAction(form: FormData): Promise<SaveResult> {
  const { place } = await actAt("moneyEdit", form, PAGE);
  try {
    await changeRecord("fund", field(form, "id"), (old) => {
      checkOurs(old, place);
      if (old.signedOn && field(form, "chosen") !== "yes") throw new SheetWriteError(`${old.name} has a signed agreement. If it fell through, clear the signed date under Edit first.`);
      return { chosen: field(form, "chosen") === "yes" ? "yes" : "" };
    });
  } catch (error) {
    return { error: friendlyError(error) };
  }
  revalidatePath(PAGE);
}

export async function removeItemAction(form: FormData) {
  const { place, page } = await actAt("moneyEdit", form, PAGE);
  await attempt(page, async () => {
    const old = await dropRecord("fund", field(form, "id"), (r) => {
      checkOurs(r, place);
      return true;
    });
    return `Removed ${old.name}.`;
  });
}
