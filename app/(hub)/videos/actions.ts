"use server";

import { save, field, type SaveResult } from "@/lib/admin-action";
import { link } from "@/lib/form";
import { requirePermission } from "@/lib/session";
import { markPosted } from "@/lib/videos";

/** The location says a finished video is up on social. */
export async function postedAction(form: FormData): Promise<SaveResult> {
  const viewer = await requirePermission("work");
  const back = field(form, "back");
  return save(/^\/(videos)?(\?|$)/.test(back) ? back : "/videos", async () => {
    const video = await markPosted(field(form, "id"), viewer, link(form, "postLink"));
    return `Marked "${video.title}" as posted.`;
  });
}
