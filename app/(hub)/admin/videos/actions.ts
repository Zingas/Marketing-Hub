"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/session";
import { setReview } from "@/lib/uploads";

/** HQ marks a clip approved, asks for a reshoot (with an optional note), or clears the review. */
export async function reviewAction(form: FormData) {
  await requireAdmin();
  const fileId = String(form.get("file") ?? "");
  const decision = String(form.get("decision") ?? "");
  const note = String(form.get("note") ?? "");
  const back = String(form.get("back") ?? "/admin/videos");
  const safeBack = back.startsWith("/admin/videos") ? back : "/admin/videos";
  const review = decision === "approved" || decision === "reshoot" ? decision : null;
  let ok = false;
  try {
    ok = await setReview(fileId, review, note);
  } catch (error) {
    console.error("Saving the review failed:", error);
  }
  const url = new URL(safeBack, "http://hub.local");
  url.searchParams.delete("notice");
  url.searchParams.delete("error");
  url.searchParams.set(ok ? "notice" : "error", ok ? (review ? "Saved the review." : "Cleared the review.") : "Couldn't save that review. Reload and try again.");
  redirect(`${url.pathname}${url.search}#${encodeURIComponent(fileId)}`);
}
