import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { resolveAccess } from "./access";
import { config } from "./config";
import { findLocation } from "./locations";
import { sameName } from "./names";
import { can } from "./permissions";
import { getRecordsFresh } from "./records";
import { isClosed, type RequestStatus } from "./request-kinds";
import { addToRequest, answerRequest, sendRequest } from "./requests";
import { getSettingsFresh } from "./settings";
import type { HubSettings, Viewer } from "./types";

// Questions that arrive from outside the hub: emails to the marketing address, and messages in a
// Cozee channel. Each becomes a question, or joins the one it's a reply to.

/** What happened to a message, for the sender's logs. */
export type Outcome = "asked" | "added" | "answered" | "ignored" | "already here";

interface Arrival {
  source: "email" | "cozee";
  /** The message's own id, and the id of the first message in its thread. (Gmail names a thread after its first message.) */
  id: string;
  thread: string;
  /** Null when it should be left alone. `location` is "" when the hub doesn't know where they work. */
  from: Viewer | null;
  title: string;
  text: string;
  link: string;
}

const MAX = 3000;
const clip = (text: string) => (text.length > MAX ? `${text.slice(0, MAX - 40).trimEnd()}\n\n(Cut short. The original has the rest.)` : text);
const oneLine = (text: string, max: number) => text.replace(/\s+/g, " ").trim().slice(0, max).trim();

/** The same message always gets the same id, so one that's delivered twice is only saved once. */
const idFor = (source: string, id: string) => createHash("sha256").update(`${source}:${id}`).digest("hex").slice(0, 16);

/** "Re: About "Yard signs"" and "Yard signs" are the same conversation. */
function topic(subject: string): string {
  const bare = subject.replace(/^(\s*(re|fwd?|aw)\s*:)+/i, "").trim();
  return (bare.match(/^(?:About|We have a question about) "(.+)"$/)?.[1] ?? bare).toLowerCase();
}

async function save({ source, id, thread, from, title, text, link }: Arrival): Promise<Outcome> {
  if (!from || !text) return "ignored";
  const { requests, requestNotes } = await getRecordsFresh();
  const own = idFor(source, id);
  if (requests.some((r) => r.id === own) || requestNotes.some((n) => n.id === own)) return "already here";

  const first = idFor(source, thread || id);
  const hq = can(from, "review");
  // Someone at a location only ever adds to their own location's questions. In Cozee, a thread is open to everyone in the channel.
  const theirs = (r: { location: string; askedBy: string }) => (from.location ? sameName(r.location, from.location) : source === "cozee" || (!r.location && r.askedBy === from.email));
  const match = requests.find((r) => !isClosed(r.status) && (hq || theirs(r)) && (r.id === first || (source === "email" && /^\s*re\s*:/i.test(title) && topic(r.title) === topic(title))));

  if (hq) {
    // The team's own messages aren't questions, but their reply to one is its answer.
    if (source !== "cozee" || !match) return "ignored";
    await answerRequest(from, match.id, { status: match.status as RequestStatus, owner: match.owner || from.name, text: clip(text) }, match.ref, own);
    return "answered";
  }
  if (match) {
    await addToRequest(from, match.id, clip(text), () => {}, own);
    return "added";
  }
  await sendRequest(from, from.location, { kind: "Question", title: oneLine(title, 120) || oneLine(text, 80), details: clip(text), link, neededBy: "" }, own);
  return "asked";
}

/** Who wrote it, as the hub sees them. Null for people whose messages the hub leaves alone. */
function writer(settings: HubSettings, email: string, name: string, known: boolean): Viewer | null {
  if (!known) return { email, name, role: "franchisee", location: "" };
  const person = resolveAccess(email, settings);
  if (!person) return null;
  const viewer = { ...person, name: person.name || name || email };
  if (can(viewer, "review")) return viewer;
  const place = findLocation(settings, viewer.location);
  return can(viewer, "work") && place ? { ...viewer, location: place.name } : null;
}

// --- Email -------------------------------------------------------------------

export interface InboundEmail {
  id: string;
  thread: string;
  from: string;
  fromName: string;
  subject: string;
  text: string;
  files: string[];
}

/** What the person wrote, without the email they were replying to or their signature. */
export function ownWords(text: string): string {
  const all = text.replace(/\r\n?/g, "\n");
  const cut = [/^-- ?$/m, /^On [^\n]+(?:\n[^\n]+)?\bwrote:\s*$/m, /^-{2,} ?Original Message ?-{2,}/im, /^_{10,}\s*\nFrom: /m, /^From: [^\n]+\n(?:Sent|Date): /m, /^You received this message because you are subscribed to/m]
    .map((p) => all.search(p))
    .filter((i) => i >= 0);
  const own = (cut.length ? all.slice(0, Math.min(...cut)) : all).split("\n").filter((l) => !l.startsWith(">")).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return own || all.trim();
}

/** An email to the marketing address. Only locations' emails are kept: everyone else's stays in the inbox. */
export async function emailArrived(mail: InboundEmail): Promise<Outcome> {
  const email = mail.from.trim().toLowerCase();
  if (!mail.id || !email.includes("@") || /^\s*(automatic reply|auto(matic)?[- ]?reply|out of office)\b/i.test(mail.subject)) return "ignored";
  const settings = await getSettingsFresh();
  const listed = settings.users.some((u) => u.email === email) || config.adminEmails.includes(email);
  if (!listed && !config.locationDomains.includes(email.split("@")[1])) return "ignored";
  const files = mail.files.map((f) => oneLine(f, 100)).filter(Boolean);
  // A forwarded email is the question, so all of it is kept.
  const forwarded = /^\s*fwd?\s*:/i.test(mail.subject);
  const words = forwarded ? mail.text.replace(/\r\n?/g, "\n").trim() : ownWords(mail.text);
  const text = [clip(words), files.length ? `Attached to the email: ${files.join(", ")}` : ""].filter(Boolean).join("\n\n") || oneLine(mail.subject, 300);
  return save({ source: "email", id: mail.id, thread: mail.thread, from: writer(settings, email, oneLine(mail.fromName, 80) || email, listed), title: mail.subject, text, link: "" });
}

// --- Cozee -------------------------------------------------------------------

/** Checks that Cozee sent it, in the last five minutes (Standard Webhooks). */
export function fromCozee(headers: Headers, body: string, secret = config.cozeeSecret, now = Date.now()): boolean {
  const at = headers.get("webhook-timestamp") ?? "";
  if (!secret || !(Math.abs(now / 1000 - Number(at)) < 300)) return false;
  const key = Buffer.from(secret.replace(/^whsec_/, ""), "base64");
  const expected = `v1,${createHmac("sha256", key).update(`${headers.get("webhook-id")}.${at}.${body}`).digest("base64")}`;
  return (headers.get("webhook-signature") ?? "").split(" ").some((given) => sameSecret(given, expected));
}

export function sameSecret(given: string, expected: string): boolean {
  const [a, b] = [Buffer.from(given), Buffer.from(expected)];
  return a.length === b.length && timingSafeEqual(a, b);
}

interface CozeeEvent {
  name?: string;
  data?: { kind?: string; messageId?: string; parentMessageId?: string | null; channelId?: string | null; messageType?: string; actorName?: string | null; hasAttachments?: boolean; url?: string | null };
  content?: { text?: string };
}

const letters = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** A message in the questions channel. Cozee gives a name and no email, so people are matched by their name in the hub. */
export async function cozeeMessage({ name, data, content }: CozeeEvent): Promise<Outcome> {
  // Only channels: a direct message is never copied here, even if the webhook is set too wide.
  if (name !== "chat.activity" || !data?.messageId || !data.channelId || data.messageType !== "text" || (data.kind !== "message" && data.kind !== "thread_reply")) return "ignored";
  const who = oneLine(data.actorName ?? "", 80);
  const settings = await getSettingsFresh();
  const named = settings.users.filter((u) => who && letters(u.name) === letters(who));
  const person = named.length === 1 ? named[0] : null;
  const text = [(content?.text ?? "").trim(), data.hasAttachments ? "There's a file with this message in Cozee." : ""].filter(Boolean).join("\n\n");
  const link = /^https:\/\//.test(data.url ?? "") ? data.url! : "";
  const title = oneLine(content?.text ?? "", 500) || "A file in Cozee";
  const short = title.length > 100 ? `${title.slice(0, 97).trimEnd()}...` : title;
  return save({ source: "cozee", id: data.messageId, thread: data.parentMessageId ?? "", from: writer(settings, person?.email ?? "", who || "Someone in Cozee", Boolean(person)), title: short, text, link });
}
