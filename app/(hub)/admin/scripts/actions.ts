"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { isMonth, monthLabel } from "@/lib/months";
import { copyScripts, deleteScript, publishDrafts, readScriptForm, saveScript, setScriptDraft } from "@/lib/script-admin";
import { requireAdmin } from "@/lib/session";
import { swapRecords } from "@/lib/sheet-write";
import { TABS } from "@/lib/tabs";

const SEEN_SOON = "Locations see it within about 5 minutes.";
const count = (n: number) => `${n} ${n === 1 ? "script" : "scripts"}`;

function board(month: string, location = "") {
  const p = new URLSearchParams();
  if (isMonth(month)) p.set("month", month);
  if (location) p.set("location", location);
  return `/admin/scripts?${p}`;
}

export async function saveScriptAction(form: FormData): Promise<SaveResult> {
  await requireAdmin();
  return save(board(field(form, "month")), async () => {
    const input = readScriptForm(form);
    await saveScript(input, field(form, "ref"));
    return input.draft ? `Saved "${input.title}" as a draft.` : `"${input.title}" is live for ${monthLabel(input.month)}. ${SEEN_SOON}`;
  });
}

/** The buttons on a script in the board. */
export async function scriptAction(form: FormData) {
  await requireAdmin();
  const ref = field(form, "ref");
  const op = field(form, "op");
  await attempt(board(field(form, "month"), field(form, "location")), async () => {
    if (op === "delete") {
      await deleteScript(ref);
      return "Deleted the script.";
    }
    const script = await setScriptDraft(ref, op !== "publish");
    return op === "publish" ? `Published "${script.title}". ${SEEN_SOON}` : `"${script.title}" is a draft again. It disappears for locations within about 5 minutes.`;
  });
}

export async function moveScriptAction(form: FormData) {
  await requireAdmin();
  await attempt(board(field(form, "month"), field(form, "location")), async () => {
    await swapRecords(TABS.scripts, field(form, "ref"), field(form, "with"));
    return "Saved the new order.";
  });
}

export async function publishAllAction(form: FormData) {
  await requireAdmin();
  await attempt(board(field(form, "month"), field(form, "location")), async () => {
    const n = await publishDrafts(form.getAll("ref").map(String));
    return `Published ${count(n)}. ${n === 1 ? SEEN_SOON : "Locations see them within about 5 minutes."}`;
  });
}

export async function copyMonthAction(form: FormData): Promise<SaveResult> {
  await requireAdmin();
  const to = field(form, "to");
  return save(board(to), async () => {
    const n = await copyScripts(form.getAll("ref").map(String), to, field(form, "for"));
    return `Copied ${count(n)} to ${monthLabel(to)} as drafts. Edit them, then publish.`;
  });
}
