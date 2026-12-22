"use server";

import { save, type SaveResult } from "@/lib/admin-action";
import { displayName } from "@/lib/assets";
import { today } from "@/lib/dates";
import { getIndex } from "@/lib/drive";
import { text } from "@/lib/form";
import { currentWrap, wrapFiles } from "@/lib/library-view";
import { addRecord, changeRecord, getRecordsFresh, SheetWriteError } from "@/lib/records";
import { requireAdmin } from "@/lib/session";

/** Signs off the files that make up the current wrap. Every other wrap file locks. */
export async function signOffAction(form: FormData): Promise<SaveResult> {
  const viewer = await requireAdmin();
  return save("/wrap", async () => {
    const ticked = new Set(form.getAll("file").map(String));
    const files = wrapFiles(await getIndex()).filter((a) => ticked.has(a.id));
    if (!files.length) throw new SheetWriteError("Tick the files that make up the approved wrap.");
    const before = currentWrap(await getRecordsFresh());
    const note = text(form, "note", 500);
    // New ones first: if this stops partway, nobody is left without a wrap to use.
    for (const f of files) await addRecord("wraps", { file: f.id, name: displayName(f.name), approvedOn: today(), approvedBy: viewer.name, note, status: "Current" });
    for (const w of before) await changeRecord("wraps", w.id, { status: "Replaced" });
    return before.length ? "Signed off. The older versions are locked for everyone but HQ." : "Signed off. Every other wrap file is locked for everyone but HQ.";
  });
}
