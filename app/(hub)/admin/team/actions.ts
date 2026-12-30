"use server";

import { save, type SaveResult } from "@/lib/admin-action";
import { SheetWriteError } from "@/lib/records";
import { requireAdmin } from "@/lib/session";
import { saveTeamTasks } from "@/lib/team-tasks-file";

const MAX_BYTES = 3 * 1024 * 1024;

export async function loadTasksAction(form: FormData): Promise<SaveResult> {
  const viewer = await requireAdmin();
  return save("/admin/team", async () => {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new SheetWriteError("Choose the CSV file first.");
    if (file.size > MAX_BYTES) throw new SheetWriteError("That file is over 3 MB, which is too big for a task list.");
    const { tasks } = await saveTeamTasks(await file.text(), viewer.name);
    return `Loaded ${tasks.length} open tasks. They replaced the old list.`;
  });
}
