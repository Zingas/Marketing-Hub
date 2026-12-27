"use server";

import { attempt } from "@/lib/admin-action";
import { moveToDatabase } from "@/lib/move";
import { requireAdmin } from "@/lib/session";

export async function moveAction() {
  const viewer = await requireAdmin();
  await attempt("/admin/database", async () => {
    const rows = await moveToDatabase(viewer.name);
    return `Done. ${rows.toLocaleString("en-US")} rows moved and checked, and the hub now uses the database.`;
  });
}
