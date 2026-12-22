"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { formatPlanDate, today } from "@/lib/dates";
import { date, email, line, needed, pick, text } from "@/lib/form";
import { PARTNER_KINDS, PARTNER_STATUSES } from "@/lib/partner-kinds";
import { actAt, checkOurs } from "@/lib/place";
import { addRecord, changeRecord, dropRecord, getRecordsFresh, SheetWriteError } from "@/lib/records";

const PAGE = "/partners";

export async function savePartnerAction(form: FormData): Promise<SaveResult> {
  const { place, page } = await actAt("work", form, PAGE);
  return save(page, async () => {
    const partner = {
      name: line(form, "name", 80),
      company: line(form, "company", 100),
      kind: pick(form, "kind", PARTNER_KINDS, "Something else"),
      phone: line(form, "phone", 40),
      email: email(form, "email"),
      status: pick(form, "status", PARTNER_STATUSES, "Not contacted"),
      nextStep: line(form, "nextStep", 200),
      nextDate: date(form, "nextDate", "The next date"),
    };
    if (!partner.name && !partner.company) throw new SheetWriteError("Add a name or a company.");
    const id = field(form, "id");
    if (id) {
      await changeRecord(
        "partners",
        id,
        (old) => {
          checkOurs(old, place);
          return partner;
        },
        field(form, "ref"),
      );
    } else {
      const same = (await getRecordsFresh()).partners.find(
        (p) => p.location === place.name && p.name.toLowerCase() === partner.name.toLowerCase() && p.company.toLowerCase() === partner.company.toLowerCase(),
      );
      if (same) throw new SheetWriteError(`${partner.name || partner.company} is already on the list.`);
      await addRecord("partners", { ...partner, location: place.name });
    }
    return `Saved ${partner.name || partner.company}.`;
  });
}

/** Writes down a call or visit, and what happens next. */
export async function addNoteAction(form: FormData): Promise<SaveResult> {
  const { viewer, place, page } = await actAt("work", form, PAGE);
  return save(page, async () => {
    const note = needed(form, "note", "Write what happened first.", 1000);
    const nextDate = date(form, "nextDate", "The next date");
    const partner = await changeRecord("partners", field(form, "id"), (old) => {
      checkOurs(old, place);
      return { nextStep: line(form, "nextStep", 200), nextDate, status: pick(form, "status", PARTNER_STATUSES, "Talking") };
    });
    await addRecord("partnerNotes", { partner: partner.id, date: today(), by: viewer.name, note });
    return nextDate ? `Saved. Next up with ${partner.name || partner.company}: ${formatPlanDate(nextDate)}.` : `Saved your note on ${partner.name || partner.company}.`;
  });
}

export async function removePartnerAction(form: FormData) {
  const { place, page } = await actAt("work", form, PAGE);
  await attempt(page, async () => {
    const old = await dropRecord("partners", field(form, "id"), (r) => {
      checkOurs(r, place);
      return true;
    });
    for (const n of (await getRecordsFresh()).partnerNotes.filter((x) => x.partner === old.id)) await dropRecord("partnerNotes", n.id);
    return `Removed ${old.name || old.company}.`;
  });
}
