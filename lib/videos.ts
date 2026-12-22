import "server-only";
import { today } from "./dates";
import { findLocation, scriptsFor } from "./locations";
import { isMonth, monthFolderName, monthLabel, slugify } from "./months";
import { can } from "./permissions";
import { addRecord, changeRecord, dropRecord, getRecordsFresh, recordsEnabled, SheetWriteError } from "./records";
import type { Rec, Records } from "./tables";
import type { HubLocation, HubSettings, Script, Upload, Viewer } from "./types";
import { folderIn, listUploads, safeName, scriptFolderName, uploadsRoot, type StoredClip } from "./uploads";

// The editing board: one video for each script a location films, from HQ's approval to the day
// it's posted. Finished cuts are kept out of the location's shared folder until they're ready.

export const STAGES = ["Approved", "Editing", "Ready", "Posted"] as const;
export type Stage = (typeof STAGES)[number];
export type Video = Rec<"videos">;

const FINISHED_FOLDER = "_Finished videos";

export function videoId(location: string, month: string, scriptId: string): string {
  return `${slugify(location)}.${month}.${scriptId}`;
}

/** Works out which location, month and script a clip was uploaded for, from the folders it's in. */
export function whereFrom(settings: HubSettings, clip: StoredClip): { place: HubLocation; month: string; script: Script } | null {
  const [top, monthFolder = "", scriptFolder = ""] = clip.path;
  const month = monthFolder.slice(0, 7);
  const place = settings.locations.find((l) => safeName(l.name).toLowerCase() === top?.toLowerCase()) ?? findLocation(settings, top);
  if (!place || !isMonth(month)) return null;
  const script = scriptsFor(settings, place.name, month).find((s) => scriptFolderName(s) === scriptFolder);
  return script ? { place, month, script } : null;
}

/** Puts a script's video on the editing board once HQ approves a clip for it, and takes it off if every approval is taken back. */
export async function updateBoard(settings: HubSettings, clip: StoredClip) {
  const from = whereFrom(settings, clip);
  if (!from || !recordsEnabled()) return;
  const id = videoId(from.place.name, from.month, from.script.id);
  const existing = (await getRecordsFresh()).videos.find((v) => v.id === id);
  const approved = (await listUploads(clip.parentId)).some((c) => (c.id === clip.id ? clip.review : c.review) === "approved");
  if (approved && !existing) {
    await addRecord("videos", { id, location: from.place.name, month: from.month, script: from.script.id, title: from.script.title, stage: "Approved" });
  } else if (!approved && existing?.stage === "Approved" && !existing.file) {
    await dropRecord("videos", id);
  }
}

/** The videos someone may see. Locations see theirs once they're ready to post. */
export function videosFor(viewer: Viewer, records: Records, location = viewer.location): Video[] {
  if (can(viewer, "editing")) return records.videos;
  const key = location.toLowerCase();
  return key ? records.videos.filter((v) => v.location.toLowerCase() === key && isOut(v)) : [];
}

/** Ready for the location to post, or already posted. */
export const isOut = (v: Pick<Video, "stage" | "file">) => Boolean(v.file) && (v.stage === "Ready" || v.stage === "Posted");

/** Whether someone may watch a finished video: HQ and editors, the location it's for, and everyone once HQ adds it to What works. */
export function mayWatchVideo(viewer: Viewer, video: Video, records: Records): boolean {
  if (can(viewer, "editing")) return true;
  if (!can(viewer, "hub") || !isOut(video)) return false;
  return video.location.toLowerCase() === viewer.location.toLowerCase() || records.winners.some((w) => w.video === video.id);
}

/** Each video has its own folder, so a new cut never mixes with another video's. */
export async function finishedFolder(video: Video): Promise<string> {
  const place = await folderIn(await folderIn(uploadsRoot(), FINISHED_FOLDER), safeName(video.location));
  return folderIn(place, safeName(`${monthLabel(video.month)} - ${video.script}`));
}

/** Records the cut that was just uploaded. HQ looks at it before the location does, so a replaced cut goes back to Editing. */
export async function cutUploaded(id: string, by: Viewer): Promise<Video> {
  const video = (await getRecordsFresh()).videos.find((v) => v.id === id);
  if (!video) throw new SheetWriteError("That video isn't on the board anymore.");
  const folder = await finishedFolder(video);
  let [newest] = await listUploads(folder);
  // Google can take a moment to list a file that just finished uploading.
  for (let tries = 0; tries < 3 && (!newest || newest.id === video.file); tries++) {
    await new Promise((done) => setTimeout(done, 1000));
    [newest] = await listUploads(folder);
  }
  if (!newest || newest.id === video.file) throw new SheetWriteError("The finished video didn't arrive. Try uploading it again.");
  return changeRecord("videos", id, (old) => ({
    file: newest.id,
    fileName: newest.name,
    owner: old.owner || by.name,
    stage: old.stage === "Posted" ? "Posted" : "Editing",
    readyOn: old.stage === "Posted" ? old.readyOn : "",
  }));
}

export async function startEditing(id: string, by: Viewer) {
  await changeRecord("videos", id, (old) => {
    if (old.stage !== "Approved") throw new SheetWriteError("Someone already started on this one.");
    return { stage: "Editing", owner: by.name };
  });
}

/** HQ's changes to a video: its stage, who has it, when it's due and the caption. */
export async function saveVideo(id: string, ref: string, input: { stage: Stage; owner: string; due: string; caption: string; note: string }) {
  await changeRecord(
    "videos",
    id,
    (old) => {
      if ((input.stage === "Ready" || input.stage === "Posted") && !old.file) throw new SheetWriteError("Upload the finished video before you mark it ready.");
      return {
        ...input,
        readyOn: input.stage === "Ready" || input.stage === "Posted" ? old.readyOn || today() : "",
        postedOn: input.stage === "Posted" ? old.postedOn || today() : "",
        postedBy: input.stage === "Posted" ? old.postedBy : "",
        postLink: input.stage === "Posted" ? old.postLink : "",
      };
    },
    ref,
  );
}

/** The location says it's posted. */
export async function markPosted(id: string, by: Viewer, postLink: string): Promise<Video> {
  return changeRecord("videos", id, (old) => {
    const theirs = by.location && old.location.toLowerCase() === by.location.toLowerCase();
    if (!theirs && !can(by, "hq")) throw new SheetWriteError("That video belongs to another location.");
    if (old.stage !== "Ready") throw new SheetWriteError(old.stage === "Posted" ? "That one's already marked as posted." : "HQ is still working on that video.");
    return { stage: "Posted", postedOn: today(), postedBy: by.name, postLink };
  });
}

/** The approved clips for a video. */
export async function approvedClips(settings: HubSettings, video: Video): Promise<{ script: Script | null; clips: Upload[] }> {
  const script = scriptsFor(settings, video.location, video.month).find((s) => s.id === video.script) ?? null;
  const monthFolder = await folderIn(await folderIn(uploadsRoot(), safeName(video.location)), monthFolderName(video.month));
  const folder = await folderIn(monthFolder, script ? scriptFolderName(script) : safeName(video.title));
  return { script, clips: (await listUploads(folder)).filter((c) => c.review === "approved") };
}
