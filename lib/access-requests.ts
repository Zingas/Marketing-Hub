import "server-only";
import { today } from "./dates";
import { addRecord, changeRecord, getRecordsFresh, recordsEnabled } from "./records";
import { readNote, signNote } from "./signed";

// When Google confirms someone's email but they aren't on the list, they can ask HQ for access
// with one tap. The signed note proves the email is theirs, so nobody can ask for someone else.

const MINUTES = 30;

export interface Asker {
  email: string;
  name: string;
}

export function askLink(person: Asker): string {
  if (!recordsEnabled()) return "/login?error=AccessDenied";
  const note = signNote("access", { email: person.email.toLowerCase().slice(0, 200), name: person.name.slice(0, 80) }, MINUTES * 60_000);
  return `/login?error=AccessDenied&ask=${encodeURIComponent(note)}`;
}

export function readAsk(note: string | undefined): Asker | null {
  const data = note ? readNote("access", note) : null;
  return data && typeof data.email === "string" ? { email: data.email, name: typeof data.name === "string" ? data.name : "" } : null;
}

/** Saves the request. Asking again only updates the one that's already waiting. */
export async function askForAccess(person: Asker, note: string) {
  const waiting = (await getRecordsFresh()).access.find((a) => a.email === person.email && a.status === "New");
  const fields = { email: person.email, name: person.name, note: note.slice(0, 300), on: today(), status: "New" };
  if (waiting) await changeRecord("access", waiting.id, { ...fields, note: fields.note || waiting.note });
  else await addRecord("access", fields);
}
