"use server";

import { redirect } from "next/navigation";
import { friendlyError } from "@/lib/admin-action";
import { dropHeld, reshootAsked } from "@/lib/outbox";
import { requirePermission } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { setReview, type StoredClip } from "@/lib/uploads";
import { updateBoard, whereFrom } from "@/lib/videos";

/** HQ marks a clip approved, asks for a reshoot (with an optional note), or clears the review. */
export async function reviewAction(form: FormData) {
  await requirePermission("review");
  const fileId = String(form.get("file") ?? "");
  const decision = String(form.get("decision") ?? "");
  const note = String(form.get("note") ?? "");
  const back = String(form.get("back") ?? "/admin/videos");
  const safeBack = /^\/(admin\/videos|jobs)(\?|$)/.test(back) ? back : "/admin/videos";
  const review = decision === "approved" || decision === "reshoot" ? decision : null;

  let clip: StoredClip | null = null;
  let problem = "Couldn't save that review. Reload and try again.";
  try {
    clip = await setReview(fileId, review, note);
  } catch (error) {
    problem = friendlyError(error);
  }
  const message = clip ? await afterReview(clip, review) : "";

  const url = new URL(safeBack, "http://hub.local");
  url.searchParams.delete("notice");
  url.searchParams.delete("error");
  url.searchParams.set(clip ? "notice" : "error", clip ? message : problem);
  redirect(`${url.pathname}${url.search}#${encodeURIComponent(fileId)}`);
}

/** Moves the video on the editing board and writes the reshoot email. The review itself is already saved. */
async function afterReview(clip: StoredClip, review: "approved" | "reshoot" | null): Promise<string> {
  const saved = review === "approved" ? "Approved" : review === "reshoot" ? "Asked for a reshoot" : "Cleared the review";
  if (clip.job) return `${saved}.`;
  const settings = await getSettings();
  await updateBoard(settings, clip).catch((error) => console.error("The editing board didn't update:", error));
  if (review !== "reshoot") {
    await dropHeld(`reshoot/${clip.id}`);
    return review === "approved" ? "Approved. The video is on the editing board." : `${saved}.`;
  }
  const from = whereFrom(settings, clip);
  const wrote =
    from !== null &&
    (await reshootAsked(settings, { id: clip.id, name: clip.name, location: from.place.name, month: from.month, script: from.script.title, note: clip.reviewNote ?? "" }));
  return wrote ? "Asked for a reshoot. The email to the owner is on the Emails page." : "Asked for a reshoot. They'll see it on their Videos page.";
}
