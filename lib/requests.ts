import "server-only";
import { today } from "./dates";
import { firstResponder, requestAnswered, requestWritten } from "./outbox";
import { addRecord, changeRecord, dropRecord, getRecordsFresh, SheetWriteError } from "./records";
import { isClosed, type RequestStatus } from "./request-kinds";
import { getSettingsFresh } from "./settings";
import type { Fields, Rec } from "./tables";
import type { Viewer } from "./types";

// Questions and requests from locations: who has each one, the conversation on it, and since
// when the location has been waiting to hear back.

type Request = Rec<"requests">;

/** Saves a new request, gives it to the first responder if HQ picked one, and lets the team know. `given` is an id from lib/inbound.ts, so a message delivered twice is saved once. */
export async function sendRequest(viewer: Viewer, location: string, asked: Pick<Fields<"requests">, "kind" | "title" | "details" | "link" | "neededBy"> & { fund?: string }, given?: string): Promise<string> {
  const now = new Date();
  const [settings, { options }] = [await getSettingsFresh(), await getRecordsFresh()];
  const first = firstResponder(settings, options);
  const id = await addRecord("requests", {
    ...asked,
    ...(given ? { id: given } : {}),
    location,
    status: "New",
    owner: first ? first.name || first.email : "",
    createdOn: today(now),
    askedAt: now.toISOString(),
    createdBy: viewer.name,
    askedBy: viewer.email,
    waitingSince: now.toISOString(),
    updatedOn: today(now),
  });
  const saved = (await getRecordsFresh()).requests.find((r) => r.id === id);
  if (saved) await requestWritten(saved, null);
  return id;
}

/** Adds a message and changes the request it's on. The message is saved first, so it can't be lost after the request is marked answered. */
async function write(viewer: Viewer, side: "HQ" | "Location", id: string, text: string, change: (old: Request) => Partial<Fields<"requests">>, ref?: string, noteId?: string) {
  const at = new Date().toISOString();
  const note = text ? { id: await addRecord("requestNotes", { ...(noteId ? { id: noteId } : {}), request: id, at, by: viewer.name, side, text }), by: viewer.name, text } : null;
  try {
    return { note, request: await changeRecord("requests", id, (old) => ({ ...change(old), ...(note ? { lastMessage: at } : {}) }), ref) };
  } catch (error) {
    if (note) await dropRecord("requestNotes", note.id).catch((e) => console.error("Couldn't take back a message:", e));
    throw error;
  }
}

/** The location adds to a request that's still open. */
export async function addToRequest(viewer: Viewer, id: string, text: string, check: (old: Request) => void, noteId?: string): Promise<void> {
  if (!text) throw new SheetWriteError("Write your message first.");
  const { note, request } = await write(viewer, "Location", id, text, (old) => {
    check(old);
    if (isClosed(old.status)) throw new SheetWriteError("That request is already closed. Send a new one instead.");
    return { status: old.status === "Waiting on you" ? "In progress" : old.status, waitingSince: old.waitingSince || new Date().toISOString(), updatedOn: today() };
  }, undefined, noteId);
  await requestWritten(request, note);
}

/** HQ sets where a request stands, who has it, and writes to the location. */
export async function answerRequest(viewer: Viewer, id: string, answer: { status: RequestStatus; owner: string; text: string; cozee?: string }, ref: string, noteId?: string): Promise<Request> {
  let was = "";
  const { note, request } = await write(
    viewer,
    "HQ",
    id,
    answer.text,
    (old) => {
      was = old.status;
      if (answer.status === "Waiting on you" && old.status !== "Waiting on you" && !answer.text) throw new SheetWriteError("Write what you need from the location, so they know what you're waiting for.");
      return {
        // Something that's been answered isn't new anymore.
        status: answer.status === "New" && answer.text ? "In progress" : answer.status,
        owner: answer.owner || (answer.text ? viewer.name : ""),
        waitingSince: answer.text || isClosed(answer.status) ? "" : old.waitingSince,
        ...(answer.cozee === undefined ? {} : { cozee: answer.cozee }),
        updatedOn: today(),
      };
    },
    ref,
    noteId,
  );
  if (note || (request.status !== was && isClosed(request.status))) await requestAnswered(request, note);
  return request;
}
