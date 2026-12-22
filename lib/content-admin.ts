import "server-only";
import { randomUUID } from "node:crypto";
import { parseDate, today } from "./dates";
import { findLocation } from "./locations";
import { getSettingsFresh } from "./settings";
import { saveRecord, SheetWriteError } from "./sheet-write";
import { TABS } from "./tabs";

// What HQ changes on the Announcements and Links pages, and in a location's plan.

function link(raw: string, required: boolean): string {
  const url = raw.trim();
  if (!url && !required) return "";
  if (!/^https?:\/\/[^\s]+$/i.test(url)) throw new SheetWriteError("Links need to start with https://.");
  return url;
}

export async function saveAnnouncement(ref: string, input: { date: string; title: string; message: string; url: string; audience: string; id: string }) {
  const title = input.title.trim().slice(0, 120);
  if (!title) throw new SheetWriteError("Give the announcement a title.");
  const group = ["", "Pre-launch", "Open"].includes(input.audience);
  const audience = group ? input.audience : findLocation(await getSettingsFresh(), input.audience)?.name;
  if (audience === undefined) throw new SheetWriteError("That location doesn't exist anymore. Pick who this is for again.");
  const id = input.id || randomUUID().slice(0, 8);
  await saveRecord(TABS.announcements, ref, [parseDate(input.date) || today(), title, input.message.trim().slice(0, 2000), link(input.url, false), audience, id]);
}

export async function saveLink(ref: string, input: { section: string; title: string; description: string; url: string; buttonLabel: string }) {
  const title = input.title.trim().slice(0, 120);
  if (!title) throw new SheetWriteError("Give the link a title.");
  await saveRecord(TABS.links, ref, [
    input.section.trim().slice(0, 60) || "Links",
    title,
    input.description.trim().slice(0, 500),
    link(input.url, true),
    input.buttonLabel.trim().slice(0, 60),
  ]);
}

export async function savePlanItem(ref: string, input: { location: string; kind: string; date: string; label: string; value: string; note: string }) {
  const location = findLocation(await getSettingsFresh(), input.location);
  if (!location) throw new SheetWriteError("That location doesn't exist anymore.");
  const label = input.label.trim().slice(0, 160);
  if (!label) throw new SheetWriteError("Fill in the description.");
  if (input.kind === "stat") {
    const value = input.value.trim().slice(0, 40);
    if (!value) throw new SheetWriteError("Fill in the number.");
    await saveRecord(TABS.plan, ref, [location.name, "stat", "", label, value, input.note.trim().slice(0, 120)]);
    return;
  }
  if (input.kind !== "milestone" && input.kind !== "phase") throw new SheetWriteError("That isn't something the plan can hold.");
  const date = parseDate(input.date);
  if (!date) throw new SheetWriteError("Pick a date.");
  await saveRecord(TABS.plan, ref, [location.name, input.kind, date, label, "", ""]);
}
