"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { date, line, pick, text } from "@/lib/form";
import { requirePermission } from "@/lib/session";
import { saveVideo, STAGES, startEditing } from "@/lib/videos";

const page = (id: string) => `/editing/${encodeURIComponent(id)}`;

export async function startEditingAction(form: FormData) {
  const viewer = await requirePermission("editing");
  const id = field(form, "id");
  await attempt(page(id), async () => {
    await startEditing(id, viewer);
    return "It's yours. Download the clips below, then upload the finished video here.";
  });
}

/** HQ decides when a video is ready for the location, and what the caption says. */
export async function saveVideoAction(form: FormData): Promise<SaveResult> {
  await requirePermission("review");
  const id = field(form, "id");
  return save(page(id), async () => {
    const stage = pick(form, "stage", STAGES, "Editing");
    await saveVideo(id, field(form, "ref"), { stage, owner: line(form, "owner", 80), due: date(form, "due", "The due date"), caption: text(form, "caption", 2200), note: text(form, "note", 1000) });
    return stage === "Ready" ? "Ready. The location can see it, download it and post it." : "Saved.";
  });
}
