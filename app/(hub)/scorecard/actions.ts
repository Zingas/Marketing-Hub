"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { date, money, text, whole } from "@/lib/form";
import { requirePermission } from "@/lib/session";
import { actAt, checkOurs, sameName } from "@/lib/place";
import { addRecord, changeRecord, dropRecord, getRecordsFresh, putRecord, SheetWriteError } from "@/lib/records";
import { mondayOf, parseWeeks, type WeekFields } from "@/lib/scorecard";
import { formatPlanDate, today } from "@/lib/dates";
import type { HubLocation } from "@/lib/types";

const PAGE = "/scorecard";

async function putWeeks(place: HubLocation, weeks: WeekFields[]) {
  const ahead = weeks.find((w) => w.week > today());
  if (ahead) throw new SheetWriteError(`The week of ${formatPlanDate(ahead.week)} hasn't started yet.`);
  const saved = (await getRecordsFresh()).weeks.filter((w) => sameName(w.location, place.name));
  for (const w of weeks) {
    const old = saved.find((s) => s.week === w.week);
    if (old) await changeRecord("weeks", old.id, w);
    else await addRecord("weeks", { ...w, location: place.name });
  }
}

export async function saveWeekAction(form: FormData): Promise<SaveResult> {
  const { place, page } = await actAt("moneyEdit", form, PAGE);
  return save(page, async () => {
    const day = date(form, "week", "The week");
    if (!day) throw new SheetWriteError("Pick any day in the week first.");
    const week = mondayOf(day);
    await putWeeks(place, [
      {
        week,
        leads: whole(form, "leads", "Leads"),
        appointments: whole(form, "appointments", "Appointments"),
        sales: whole(form, "sales", "Sales"),
        revenue: money(form, "revenue", "The sales amount"),
        spend: money(form, "spend", "Marketing spend"),
      },
    ]);
    return `Saved the week of ${formatPlanDate(week)}.`;
  });
}

const MOST_WEEKS = 60;

export async function pasteWeeksAction(form: FormData): Promise<SaveResult> {
  const { place, page } = await actAt("moneyEdit", form, PAGE);
  return save(page, async () => {
    let weeks: WeekFields[];
    try {
      weeks = parseWeeks(text(form, "rows", 10_000));
    } catch (error) {
      throw new SheetWriteError((error as Error).message);
    }
    if (weeks.length > MOST_WEEKS) throw new SheetWriteError(`That's ${weeks.length} weeks. Paste ${MOST_WEEKS} or fewer at a time.`);
    await putWeeks(place, weeks);
    return `Saved ${weeks.length} ${weeks.length === 1 ? "week" : "weeks"}.`;
  });
}

export async function removeWeekAction(form: FormData) {
  const { place, page } = await actAt("moneyEdit", form, PAGE);
  await attempt(page, async () => {
    const old = await dropRecord("weeks", field(form, "id"), (r) => {
      checkOurs(r, place);
      return true;
    });
    return `Removed the week of ${formatPlanDate(old.week)}.`;
  });
}

export async function saveGoalsAction(form: FormData): Promise<SaveResult> {
  await requirePermission("hq");
  const { place, page } = await actAt("moneyEdit", form, PAGE);
  return save(page, async () => {
    await putRecord("goals", place.name, {
      leads: whole(form, "leads", "Leads"),
      appointments: whole(form, "appointments", "Appointments"),
      sales: whole(form, "sales", "Sales"),
      costPerAppointment: money(form, "costPerAppointment", "Cost per appointment"),
    });
    return `Saved the goals for ${place.displayName}.`;
  });
}
