import "server-only";
import { isDemo } from "./config";
import { today } from "./dates";
import { answerEmail, reportEmail, requestEmail, reshootEmail, scriptsEmail, type Draft } from "./emails";
import { hubLink } from "./hub-url";
import { activeLocations, findLocation, isFor, ownersAt, scriptsFor, workersAt } from "./locations";
import { emailEnabled, sendEmail } from "./mailer";
import { addRecord, changeRecord, getRecordsFresh, recordsEnabled, SheetWriteError } from "./records";
import { can } from "./permissions";
import { getSettingsFresh } from "./settings";
import { isClosed } from "./request-kinds";
import type { Rec } from "./tables";
import type { HubSettings, HubUser, Script } from "./types";

// Every email the hub writes waits here until HQ sends it. HQ can choose to let a kind of
// email go out on its own (on the Emails page), and until then nothing leaves the hub.

export const EMAIL_KINDS = { scripts: "New scripts", reshoot: "Reshoots", report: "Monthly reports", request: "New questions", answer: "Answers" } as const;
export type EmailKind = keyof typeof EMAIL_KINDS;

export const autoOption = (kind: EmailKind) => `email.auto.${kind}`;

export function sendsItself(options: Rec<"options">[], kind: string): boolean {
  return options.find((o) => o.id === `email.auto.${kind}`)?.value === "yes";
}

/** Writes an email, or rewrites the one that's still waiting for the same thing. Sends it only if HQ lets that kind go out on its own. */
async function hold(kind: EmailKind, key: string, location: string, to: string[], draft: Draft) {
  const records = await getRecordsFresh();
  const fields = { kind, key, location, to: to.join(", "), subject: draft.subject, body: draft.body, status: "Waiting", createdOn: today() };
  const waiting = records.outbox.find((e) => e.key === key && e.status === "Waiting");
  let id = waiting?.id;
  if (id) await changeRecord("outbox", id, fields);
  else id = await addRecord("outbox", fields);
  if (sendsItself(records.options, kind) && emailEnabled()) await sendHeld(id);
}

const ADDRESS = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

export function readAddresses(raw: string): string[] {
  return [...new Set(raw.split(/[,;\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];
}

/** Sends one held email. It's marked first, so two people pressing Send can't send it twice. */
export async function sendHeld(id: string, ref?: string): Promise<string> {
  if (!emailEnabled()) throw new SheetWriteError("Email isn't set up yet, so nothing was sent. It needs SENDGRID_API_KEY and HUB_EMAIL_FROM in Vercel (README → Email).");
  const email = await changeRecord(
    "outbox",
    id,
    (old) => {
      if (old.status !== "Waiting" && old.status !== "Failed") throw new SheetWriteError("That email was already sent or set aside.");
      const to = readAddresses(old.to);
      if (!to.length) throw new SheetWriteError("Add an address to send it to first.");
      const bad = to.find((a) => !ADDRESS.test(a));
      if (bad) throw new SheetWriteError(`${bad} doesn't look like an email address.`);
      return { status: "Sending", problem: "" };
    },
    ref,
  );
  try {
    await sendEmail({ to: readAddresses(email.to), subject: email.subject, body: email.body });
  } catch (error) {
    const problem = error instanceof Error ? error.message : String(error);
    console.error("Email not sent:", problem);
    // A timeout means it may have gone out, so don't invite a second copy.
    const unsure = error instanceof Error && error.name === "TimeoutError";
    await changeRecord("outbox", id, { status: unsure ? "Sending" : "Failed", problem: problem.slice(0, 300) });
    throw new SheetWriteError(unsure ? "The email service didn't answer, so this one may or may not have gone out. Check with the location before sending another." : "The email service refused that one. It's still here, with the reason.");
  }
  await changeRecord("outbox", id, { status: "Sent", sentOn: today(), problem: isDemo ? "Demo mode: nothing really went out." : "" });
  return email.to;
}

/** An email is a courtesy: if one can't be written, the change it's about still stands. */
async function quietly(what: string, write: () => Promise<number>): Promise<number> {
  if (!recordsEnabled()) return 0;
  try {
    return await write();
  } catch (error) {
    console.error(`Couldn't write the ${what} email:`, error);
    return 0;
  }
}

/** After scripts are published: one email for each location they're for, listing that month's scripts. */
export async function scriptsPosted(scripts: Pick<Script, "month" | "locations">[]): Promise<number> {
  return quietly("scripts", async () => {
    const [settings, records] = [await getSettingsFresh(), await getRecordsFresh()];
    let n = 0;
    for (const month of new Set(scripts.map((s) => s.month))) {
      const published = scripts.filter((s) => s.month === month);
      for (const place of activeLocations(settings)) {
        if (!published.some((s) => isFor(s as Script, place.name))) continue;
        const to = workersAt(settings, place.name);
        const titles = scriptsFor(settings, place.name, month).map((s) => s.title);
        if (!to.length || !titles.length) continue;
        const key = `scripts/${month}/${place.name}`;
        const url = await hubLink(`/videos?month=${month}`);
        const added = records.outbox.some((e) => e.key === key && e.status === "Sent");
        await hold("scripts", key, place.name, to, scriptsEmail({ place: place.displayName, month, titles, url, added }));
        n++;
      }
    }
    return n;
  });
}

/** After a script is taken back or changed: fixes the emails still waiting about that month. */
export async function scriptsChanged(month: string) {
  await quietly("scripts", async () => {
    const [settings, records] = [await getSettingsFresh(), await getRecordsFresh()];
    const waiting = records.outbox.filter((e) => e.status === "Waiting" && e.key.startsWith(`scripts/${month}/`));
    for (const email of waiting) {
      const place = findLocation(settings, email.location);
      const titles = place ? scriptsFor(settings, place.name, month).map((s) => s.title) : [];
      if (!place || !titles.length) {
        await changeRecord("outbox", email.id, { status: "Set aside" });
        continue;
      }
      const added = records.outbox.some((e) => e.key === email.key && e.status === "Sent");
      await changeRecord("outbox", email.id, scriptsEmail({ place: place.displayName, month, titles, url: await hubLink(`/videos?month=${month}`), added }));
    }
    return waiting.length;
  });
}

/** After HQ asks for a reshoot: a note to the location's owner with a link to the clip. */
export async function reshootAsked(settings: HubSettings, clip: { id: string; name: string; location: string; month: string; script: string; note: string }): Promise<boolean> {
  const written = await quietly("reshoot", async () => {
    const place = findLocation(settings, clip.location);
    const to = place ? ownersAt(settings, place.name) : [];
    if (!place || !to.length) return 0;
    const url = await hubLink(`/videos?month=${clip.month}#clip-${clip.id}`);
    await hold("reshoot", `reshoot/${clip.id}`, place.name, to, reshootEmail({ place: place.displayName, clip: clip.name, script: clip.script, note: clip.note, url }));
    return 1;
  });
  return written > 0;
}

/** The HQ person who gets new questions first, picked on the requests page. Null if nobody is, or they can't answer anymore. */
export function firstResponder(settings: HubSettings, options: Rec<"options">[]): HubUser | null {
  const email = options.find((o) => o.id === FIRST_RESPONDER)?.value;
  return settings.users.find((u) => u.email === email && can(u, "review")) ?? null;
}

export const FIRST_RESPONDER = "requests.first";

type Message = { id: string; by: string; text: string };

/** After a location writes: a note to whoever has the request, the first responder, or everyone who answers requests. */
export async function requestWritten(request: Rec<"requests">, message: Message | null) {
  await quietly("request", async () => {
    const [settings, { options }] = [await getSettingsFresh(), await getRecordsFresh()];
    const team = settings.users.filter((u) => can(u, "review"));
    const one = team.find((u) => request.owner && u.name === request.owner) ?? firstResponder(settings, options);
    const to = one ? [one.email] : team.map((u) => u.email);
    if (!to.length) return 0;
    const place = findLocation(settings, request.location)?.displayName ?? (request.location || "an unknown location");
    const url = await hubLink(`/requests#${request.id}`);
    await hold(
      "request",
      `request/${message?.id ?? request.id}`,
      request.location,
      to,
      requestEmail({ place, kind: request.kind, title: request.title, by: message?.by ?? request.createdBy, text: message?.text ?? request.details, neededBy: request.neededBy, url, added: Boolean(message) }),
    );
    return 1;
  });
}

/** After HQ answers or closes a request: a note to the person who asked, or the location's owner if they've left. */
export async function requestAnswered(request: Rec<"requests">, message: Message | null) {
  await quietly("answer", async () => {
    const settings = await getSettingsFresh();
    const place = findLocation(settings, request.location);
    if (!place) return 0;
    const to = workersAt(settings, place.name).includes(request.askedBy) ? [request.askedBy] : ownersAt(settings, place.name);
    if (!to.length) return 0;
    const url = await hubLink(`/requests${isClosed(request.status) ? "?show=closed" : ""}#${request.id}`);
    await hold("answer", `answer/${message?.id ?? `${request.id}/${request.status}`}`, place.name, to, answerEmail({ place: place.displayName, title: request.title, status: request.status, text: message?.text ?? "", url }));
    return 1;
  });
}

/** Sets aside an email that no longer applies, like a reshoot HQ took back. */
export async function dropHeld(key: string) {
  await quietly("held", async () => {
    const waiting = (await getRecordsFresh()).outbox.find((e) => e.key === key && e.status === "Waiting");
    if (waiting) await changeRecord("outbox", waiting.id, { status: "Set aside" });
    return waiting ? 1 : 0;
  });
}

/** On the first of the month: tells each open location its report is ready. */
export async function reportsReady(month: string): Promise<number> {
  return quietly("report", async () => {
    const [settings, records] = [await getSettingsFresh(), await getRecordsFresh()];
    let n = 0;
    for (const place of activeLocations(settings)) {
      const key = `report/${month}/${place.name}`;
      const to = ownersAt(settings, place.name);
      if (place.status !== "Open" || !to.length || records.outbox.some((e) => e.key === key)) continue;
      const url = await hubLink(`/report?month=${month}`);
      await hold("report", key, place.name, to, reportEmail({ place: place.displayName, month, url }));
      n++;
    }
    return n;
  });
}
