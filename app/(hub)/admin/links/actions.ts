"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { saveLink } from "@/lib/content-admin";
import { requireAdmin } from "@/lib/session";
import { removeRecord, swapRecords } from "@/lib/sheet-write";
import { TABS } from "@/lib/tabs";

const PAGE = "/admin/links";

export async function saveLinkAction(form: FormData): Promise<SaveResult> {
  await requireAdmin();
  const ref = field(form, "ref");
  return save(PAGE, async () => {
    await saveLink(ref, {
      section: field(form, "section"),
      title: field(form, "title"),
      description: field(form, "description"),
      url: field(form, "url"),
      buttonLabel: field(form, "buttonLabel"),
    });
    return ref ? "Saved the link." : "Added the link. Everyone sees it on Order & shop within about 5 minutes.";
  });
}

export async function deleteLinkAction(form: FormData) {
  await requireAdmin();
  await attempt(PAGE, async () => {
    await removeRecord(TABS.links, field(form, "ref"));
    return "Deleted the link.";
  });
}

export async function moveLinkAction(form: FormData) {
  await requireAdmin();
  await attempt(PAGE, async () => {
    await swapRecords(TABS.links, field(form, "ref"), field(form, "with"));
    return "Saved the new order.";
  });
}
