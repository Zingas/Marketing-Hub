"use server";

import { friendlyError, type SaveResult } from "@/lib/admin-action";
import { libraryFile, savedId } from "@/lib/library";
import { dropRecord, getRecordsFresh, putRecord, SheetWriteError } from "@/lib/records";
import { requireViewer } from "@/lib/session";

const MOST = 200;

/** Adds a library file to someone's own list, or takes it off. */
export async function setSaved(file: string, on: boolean): Promise<SaveResult> {
  const viewer = await requireViewer();
  const email = viewer.email.toLowerCase();
  const id = savedId(email, String(file));
  try {
    const mine = (await getRecordsFresh()).saved.filter((s) => s.email === email);
    if (!on) {
      if (mine.some((s) => s.id === id)) await dropRecord("saved", id);
      return;
    }
    if (typeof (await libraryFile(viewer, String(file))) === "string") throw new SheetWriteError("That file isn't in the library anymore.");
    if (mine.length >= MOST) throw new SheetWriteError(`You've saved ${MOST} files. Take some off the list first.`);
    await putRecord("saved", id, { email, file: String(file) });
  } catch (error) {
    return { error: friendlyError(error) };
  }
}
