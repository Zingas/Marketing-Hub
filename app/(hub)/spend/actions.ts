"use server";

import { field, save, type SaveResult } from "@/lib/admin-action";
import { money, text } from "@/lib/form";
import { isMonth, monthLabel } from "@/lib/months";
import { can } from "@/lib/permissions";
import { actAt, sameName } from "@/lib/place";
import { addRecord, changeRecord, getRecordsFresh, SheetWriteError } from "@/lib/records";

/** One month's planned and actual spending for a location. */
export async function saveSpendAction(form: FormData): Promise<SaveResult> {
  const { viewer, place, page } = await actAt("moneyEdit", form, "/spend");
  return save(page, async () => {
    const month = field(form, "month");
    if (!isMonth(month)) throw new SheetWriteError("Pick a month first.");
    const fields = {
      paidActual: money(form, "paidActual", "Paid media"),
      localActual: money(form, "localActual", "Local marketing"),
      revenue: money(form, "revenue", "Net revenue"),
      note: text(form, "note", 500),
      // HQ plans paid media; the location plans local marketing in its fund.
      ...(can(viewer, "hq") ? { paidPlanned: money(form, "paidPlanned", "Planned paid media") } : {}),
    };
    const old = (await getRecordsFresh()).spend.find((s) => s.month === month && sameName(s.location, place.name));
    // The form carries what the person saw, so two people can't undo each other without knowing.
    if ((old?.ref ?? "") !== field(form, "ref")) throw new SheetWriteError("Someone changed this month since you opened it. Reload the page to see the latest version.");
    if (old) await changeRecord("spend", old.id, fields, old.ref);
    else await addRecord("spend", { ...fields, location: place.name, month });
    return `Saved ${monthLabel(month)}.`;
  });
}
