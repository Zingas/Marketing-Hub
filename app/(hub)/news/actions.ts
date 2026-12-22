"use server";

import { attempt, field } from "@/lib/admin-action";
import { readId } from "@/lib/announcements";
import { today } from "@/lib/dates";
import { putRecord } from "@/lib/records";
import { requireViewer } from "@/lib/session";

/** Someone pressed "Got it" on an announcement. */
export async function gotItAction(form: FormData) {
  const viewer = await requireViewer();
  const announcement = field(form, "announcement").slice(0, 120);
  await attempt("/", async () => {
    if (announcement) await putRecord("reads", readId(announcement, viewer.email), { announcement, email: viewer.email, location: viewer.location, on: today() });
    return "Thanks. HQ can see you've read it.";
  });
}
