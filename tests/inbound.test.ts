import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGoogle } from "./fake-google";

// Questions that come in by email and from Cozee, through the same doors Zapier and Cozee use.

vi.mock("google-auth-library", () => ({ GoogleAuth: class { getAccessToken = async () => "token"; } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "hub.example.com" }) }));

const VERO = "Vero Beach, FL";
const NASH = "Nashville, TN";
const KEY = Buffer.from("a signing key").toString("base64");

async function hub() {
  vi.resetModules();
  const [email, cozee] = [await import("@/app/api/inbound/email/route"), await import("@/app/api/inbound/cozee/route")];
  return { email: email.POST, cozee: cozee.POST, ...(await import("@/lib/inbound")), ...(await import("@/lib/requests")), ...(await import("@/lib/records")) };
}
type Hub = Awaited<ReturnType<typeof hub>>;

beforeEach(() => {
  const google = new FakeGoogle();
  google.addSheet(
    "_Hub Settings",
    ["library"],
    {
      Locations: { columns: 5, rows: [["Location", "Display name", "Launch date", "Territory", "Status"], [VERO, "Vero Beach", "2026-06-01", "", "Open"], [NASH, "Nashville", "2026-06-01", "", "Open"]] },
      Users: {
        columns: 5,
        rows: [["Email", "Name", "Location", "Role", "Position"], ["taylor@example.com", "Taylor Quinn", VERO, "", "Owner"], ["drew@example.com", "Drew Patel", NASH, "", "Owner"], ["look@example.com", "Lee Look", NASH, "viewer", ""], ["morgan@example.com", "Morgan Ellis", "", "reviewer", ""]],
      },
    },
    "settings",
  );
  vi.stubGlobal("fetch", (input: string, init?: RequestInit) => google.fetch(input, init));
  const set = { HUB_DEMO: "", GOOGLE_SERVICE_ACCOUNT_KEY: "{}", HUB_DRIVE_FOLDER_ID: "library", HUB_UPLOADS_FOLDER_ID: "uploads", HUB_SETTINGS_SHEET_ID: "settings", HUB_URL: "https://hub.example.com", HUB_INBOUND_SECRET: "door", HUB_COZEE_SECRET: `whsec_${KEY}`, HUB_LOCATION_DOMAINS: "zees.example", HUB_ADMIN_EMAILS: "boss@example.com" };
  for (const [k, v] of Object.entries(set)) vi.stubEnv(k, v);
});

const mail = (over = {}) => ({ id: "m1", thread: "m1", from: "Taylor@example.com", fromName: "Taylor", subject: "Yard signs", text: "How many can we get?\r\n\r\n-- \r\nTaylor Quinn\r\n555-0100", files: [], ...over });
const send = async (h: Hub, body: object, secret = "door") => {
  const r = await h.email(new Request("https://hub.example.com/api/inbound/email", { method: "POST", headers: { authorization: `Bearer ${secret}` }, body: JSON.stringify(body) }));
  return r.ok ? (await r.json()).outcome : r.status;
};
const chat = (over = {}, text = "Can we run a radio ad?") => ({ name: "chat.activity", data: { kind: "message", messageId: "c1", parentMessageId: null, channelId: "ch", messageType: "text", actorName: "Taylor Quinn", hasAttachments: false, url: "https://app.cozee.example/m/c1", ...over }, content: { text } });
const post = async (h: Hub, event: object, { at = Date.now() / 1000, key = KEY } = {}) => {
  const body = JSON.stringify(event);
  const stamp = String(Math.floor(at));
  const sig = createHmac("sha256", Buffer.from(key, "base64")).update(`e1.${stamp}.${body}`).digest("base64");
  const r = await h.cozee(new Request("https://hub.example.com/api/inbound/cozee", { method: "POST", headers: { "webhook-id": "e1", "webhook-timestamp": stamp, "webhook-signature": `v1,old v1,${sig}` }, body }));
  return r.status === 200 ? (await r.json()).outcome : r.status;
};
const all = (h: Hub) => h.getRecordsFresh();

describe("an email to the marketing address", () => {
  it("becomes a question from the sender's location, once", async () => {
    const h = await hub();
    expect(await send(h, mail({ files: ["sign.pdf"] }))).toBe("asked");
    expect(await send(h, mail())).toBe("already here");
    const { requests, outbox } = await all(h);
    expect(requests).toMatchObject([{ kind: "Question", location: VERO, title: "Yard signs", details: "How many can we get?\n\nAttached to the email: sign.pdf", askedBy: "taylor@example.com", createdBy: "Taylor Quinn", status: "New" }]);
    expect(requests[0].waitingSince).not.toBe("");
    expect(outbox).toMatchObject([{ kind: "request", to: "morgan@example.com" }]);
  });

  it("joins the question it replies to, by thread or by the hub's own subject line", async () => {
    const h = await hub();
    await send(h, mail());
    const text = "Make it 20.\n\nOn Mon, Dec 28, 2026 at 1:00 PM Marketing <\nmarketing@example.com> wrote:\n> How many?";
    expect(await send(h, mail({ id: "m2", subject: "Re: Yard signs", text }))).toBe("added");
    expect(await send(h, mail({ id: "m3", thread: "t9", subject: 'Re: We have a question about "Yard signs"', text: "The small ones." }))).toBe("added");
    const { requests, requestNotes } = await all(h);
    expect(requests).toHaveLength(1);
    expect(requestNotes.map((n) => [n.side, n.text])).toEqual([["Location", "Make it 20."], ["Location", "The small ones."]]);
    expect(await send(h, mail({ id: "m2", subject: "Re: Yard signs", text }))).toBe("already here");
  });

  it("starts a new question for another location, a new email with an old subject, or a closed question", async () => {
    const h = await hub();
    await send(h, mail());
    expect(await send(h, mail({ id: "m2", thread: "m1", from: "drew@example.com", subject: "Re: Yard signs" }))).toBe("asked");
    expect(await send(h, mail({ id: "m3", thread: "t3" }))).toBe("asked");
    const { requests } = await all(h);
    for (const r of requests) await h.changeRecord("requests", r.id, { status: "Done" });
    expect(await send(h, mail({ id: "m4", subject: "Re: Yard signs" }))).toBe("asked");
  });

  it("leaves vendors, the team, read-only people and auto-replies in the inbox", async () => {
    const h = await hub();
    for (const over of [{ from: "ads@radio.example" }, { from: "morgan@example.com" }, { from: "boss@example.com" }, { from: "look@example.com" }, { subject: "Automatic reply: Yard signs" }, { from: "" }]) expect(await send(h, mail(over))).toBe("ignored");
    expect((await all(h)).requests).toEqual([]);
  });

  it("keeps a question from a location's address the hub doesn't know", async () => {
    const h = await hub();
    expect(await send(h, mail({ from: "new@zees.example", fromName: "New Owner" }))).toBe("asked");
    expect(await send(h, mail({ id: "m2", from: "new@zees.example", text: "Still waiting" }))).toBe("added");
    expect((await all(h)).requests).toMatchObject([{ location: "", createdBy: "New Owner", askedBy: "new@zees.example" }]);
  });

  it("needs the secret", async () => {
    const h = await hub();
    expect(await send(h, mail(), "wrong")).toBe(401);
    vi.stubEnv("HUB_INBOUND_SECRET", "");
    expect(await send(await hub(), mail(), "")).toBe(401);
  });

  it("keeps everything when there's nothing but a quote, and all of a forwarded email", async () => {
    const h = await hub();
    expect(h.ownWords("> only this")).toBe("> only this");
    await send(h, mail({ subject: "Fwd: Sponsor us", text: "Worth it?\n\n---------- Forwarded message ---------\nFrom: A <a@b.c>\nDate: Mon\nHi there" }));
    expect((await all(h)).requests[0].details).toContain("Hi there");
  });
});

describe("a message in the Cozee channel", () => {
  it("becomes a question, takes replies, and a team reply answers it", async () => {
    const h = await hub();
    expect(await post(h, chat())).toBe("asked");
    expect(await post(h, chat())).toBe("already here");
    expect(await post(h, chat({ kind: "thread_reply", messageId: "c2", parentMessageId: "c1" }, "For March."))).toBe("added");
    expect((await all(h)).requests).toMatchObject([{ location: VERO, title: "Can we run a radio ad?", link: "https://app.cozee.example/m/c1", askedBy: "taylor@example.com" }]);
    expect(await post(h, chat({ kind: "thread_reply", messageId: "c3", parentMessageId: "c1", actorName: "morganellis" }, "Yes, send the quote."))).toBe("answered");
    const { requests, requestNotes } = await all(h);
    expect(requests).toMatchObject([{ status: "In progress", owner: "Morgan Ellis", waitingSince: "" }]);
    expect(requestNotes.map((n) => n.side)).toEqual(["Location", "HQ"]);
  });

  it("ignores the team's own posts, reactions, notices and direct messages", async () => {
    const h = await hub();
    for (const over of [{ actorName: "Morgan Ellis" }, { kind: "reaction" }, { messageType: "system" }, { channelId: null }]) expect(await post(h, chat(over))).toBe("ignored");
    expect((await all(h)).requests).toEqual([]);
  });

  it("keeps a question from a name the hub doesn't know", async () => {
    const h = await hub();
    expect(await post(h, chat({ actorName: "george" }))).toBe("asked");
    expect((await all(h)).requests).toMatchObject([{ location: "", createdBy: "george", askedBy: "" }]);
  });

  it("only listens to Cozee", async () => {
    const h = await hub();
    expect(await post(h, chat(), { key: Buffer.from("other").toString("base64") })).toBe(401);
    expect(await post(h, chat(), { at: Date.now() / 1000 - 900 })).toBe(401);
    vi.stubEnv("HUB_COZEE_SECRET", "");
    const unset = await hub();
    expect(await post(unset, { name: "webhook.test" })).toBe(204);
    expect(await post(unset, chat())).toBe(503);
  });
});
