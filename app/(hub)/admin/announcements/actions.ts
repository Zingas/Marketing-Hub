"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { saveAnnouncement } from "@/lib/content-admin";
import { requireAdmin } from "@/lib/session";
import { removeRecord } from "@/lib/sheet-write";
import { TABS } from "@/lib/tabs";

const PAGE = "/admin/announcements";

export async function saveAnnouncementAction(form: FormData): Promise<SaveResult> {
  await requireAdmin();
  const ref = field(form, "ref");
  return save(PAGE, async () => {
    await saveAnnouncement(ref, { date: field(form, "date"), title: field(form, "title"), message: field(form, "message"), url: field(form, "url"), audience: field(form, "audience"), id: field(form, "id") });
    return ref ? "Saved the announcement." : "Posted. The people it's for see it on their home page within about 5 minutes.";
  });
}

export async function deleteAnnouncementAction(form: FormData) {
  await requireAdmin();
  await attempt(PAGE, async () => {
    await removeRecord(TABS.announcements, field(form, "ref"));
    return "Deleted the announcement.";
  });
}
