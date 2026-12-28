import { beforeEach, describe, expect, it, vi } from "vitest";
import { needsReply, replyBy, replyLate } from "@/lib/request-kinds";
import type { Viewer } from "@/lib/types";
import { FakeGoogle } from "./fake-google";

// A franchisee's question, from asking to answered, run against a stand-in for Google.

vi.mock("google-auth-library", () => ({ GoogleAuth: class { getAccessToken = async () => "token"; } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "hub.example.com" }) }));

const VERO = "Vero Beach, FL";
const taylor: Viewer = { email: "taylor@example.com", name: "Taylor", role: "franchisee", location: VERO };
const morgan: Viewer = { email: "morgan@example.com", name: "Morgan", role: "reviewer", location: "" };
const asked = { kind: "Question", title: "Can ads target part of a ZIP?", details: "Half of it is too far.", link: "", neededBy: "" };
let sent: { to: string; subject: string; text: string }[];

async function hub() {
  vi.resetModules();
  return { ...(await import("@/lib/requests")), ...(await import("@/lib/outbox")), ...(await import("@/lib/records")) };
}
type Hub = Awaited<ReturnType<typeof hub>>;

beforeEach(() => {
  const google = new FakeGoogle();
  sent = [];
  google.addSheet(
    "_Hub Settings",
    ["library"],
    {
      Locations: { columns: 5, rows: [["Location", "Display name", "Launch date", "Territory", "Status"], [VERO, "Vero Beach", "2026-06-01", "", "Open"]] },
      Users: {
        columns: 5,
        rows: [["Email", "Name", "Location", "Role", "Position"], ["taylor@example.com", "Taylor", VERO, "", "Owner"], ["pat@example.com", "Pat", VERO, "manager", ""], ["morgan@example.com", "Morgan", "", "reviewer", ""], ["alex@example.com", "Alex", "", "admin", ""]],
      },
    },
    "settings",
  );
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    if (!String(input).startsWith("https://api.sendgrid.com/")) return google.fetch(input, init);
    const mail = JSON.parse(String(init!.body));
    sent.push({ to: mail.personalizations[0].to.map((t: { email: string }) => t.email).join(", "), subject: mail.subject, text: mail.content[0].value });
    return new Response(null, { status: 202 });
  });
  const set = { HUB_DEMO: "", GOOGLE_SERVICE_ACCOUNT_KEY: "{}", HUB_DRIVE_FOLDER_ID: "library", HUB_UPLOADS_FOLDER_ID: "uploads", HUB_SETTINGS_SHEET_ID: "settings", HUB_URL: "https://hub.example.com", SENDGRID_API_KEY: "key", HUB_EMAIL_FROM: "hub@example.com" };
  for (const [k, v] of Object.entries(set)) vi.stubEnv(k, v);
});

const letSend = async (h: Hub) => {
  await h.putRecord("options", h.autoOption("request"), { value: "yes" });
  await h.putRecord("options", h.autoOption("answer"), { value: "yes" });
};
const now = async (h: Hub, id: string) => (await h.getRecordsFresh()).requests.find((r) => r.id === id)!;

describe("a question", () => {
  it("goes to the first responder, and the answer goes back to the person who asked", async () => {
    const h = await hub();
    await letSend(h);
    await h.putRecord("options", h.FIRST_RESPONDER, { value: "morgan@example.com" });
    const id = await h.sendRequest(taylor, VERO, asked);
    const question = await now(h, id);
    expect(question).toMatchObject({ status: "New", owner: "Morgan", askedBy: "taylor@example.com" });
    expect(needsReply(question)).toBe(true);
    expect(sent).toMatchObject([{ to: "morgan@example.com", subject: "Question from Vero Beach: Can ads target part of a ZIP?" }]);

    await h.answerRequest(morgan, id, { status: "New", owner: "Morgan", text: "Yes, by radius." }, question.ref);
    const answered = await now(h, id);
    expect(answered.status).toBe("In progress");
    expect(needsReply(answered)).toBe(false);
    expect(sent[1].to).toBe("taylor@example.com");
    expect(sent[1].text).toContain("Yes, by radius.");
  });

  it("keeps the whole conversation, and writing back puts it in HQ's pile again", async () => {
    const h = await hub();
    const id = await h.sendRequest(taylor, VERO, asked);
    await h.answerRequest(morgan, id, { status: "Waiting on you", owner: "", text: "Which half?" }, (await now(h, id)).ref);
    expect(needsReply(await now(h, id))).toBe(false);
    await h.addToRequest(taylor, id, "The beach side.", () => {});
    const back = await now(h, id);
    expect(back).toMatchObject({ status: "In progress", owner: "Morgan" });
    expect(needsReply(back)).toBe(true);
    await h.answerRequest(morgan, id, { status: "Done", owner: "Morgan", text: "All set." }, back.ref);
    expect((await h.getRecordsFresh()).requestNotes.map((n) => [n.side, n.text])).toEqual([["HQ", "Which half?"], ["Location", "The beach side."], ["HQ", "All set."]]);
    await expect(h.addToRequest(taylor, id, "One more thing", () => {})).rejects.toThrow(/already closed/);
    expect((await h.getRecordsFresh()).requestNotes).toHaveLength(3);
  });

  it("still counts as waiting when HQ changes the status without answering", async () => {
    const h = await hub();
    const id = await h.sendRequest(taylor, VERO, asked);
    await h.answerRequest(morgan, id, { status: "In progress", owner: "Alex", text: "" }, (await now(h, id)).ref);
    expect(needsReply(await now(h, id))).toBe(true);
    await expect(h.answerRequest(morgan, id, { status: "Waiting on you", owner: "", text: "" }, (await now(h, id)).ref)).rejects.toThrow(/what you need/);
  });

  it("doesn't keep an answer written from an out-of-date page", async () => {
    const h = await hub();
    const id = await h.sendRequest(taylor, VERO, asked);
    const { ref } = await now(h, id);
    await h.addToRequest(taylor, id, "Never mind the north half.", () => {});
    await expect(h.answerRequest(morgan, id, { status: "Done", owner: "", text: "Old answer" }, ref)).rejects.toThrow(/changed or removed/);
    expect((await h.getRecordsFresh()).requestNotes.map((n) => n.text)).toEqual(["Never mind the north half."]);
  });

  it("tells the whole team when nobody is first, and waits for HQ to press Send", async () => {
    const h = await hub();
    await h.sendRequest(taylor, VERO, asked);
    expect(sent).toEqual([]);
    expect((await h.getRecordsFresh()).outbox).toMatchObject([{ kind: "request", status: "Waiting", to: "morgan@example.com, alex@example.com" }]);
  });
});

describe("when an answer is due", () => {
  const waiting = (at: string) => ({ status: "In progress", waitingSince: at });
  it("is the next business day, in Eastern time", () => {
    expect(replyBy(waiting("2027-01-04T15:00:00Z"))).toBe("2027-01-05");
    expect(replyBy(waiting("2027-01-05T03:00:00Z"))).toBe("2027-01-05"); // Still Monday evening.
    expect(replyBy(waiting("2027-01-08T15:00:00Z"))).toBe("2027-01-11");
    expect(replyLate(waiting("2027-01-08T15:00:00Z"), "2027-01-11")).toBe(false);
    expect(replyLate(waiting("2027-01-08T15:00:00Z"), "2027-01-12")).toBe(true);
  });
  it("doesn't apply once it's closed or answered", () => {
    expect(replyBy({ status: "Done", waitingSince: "2027-01-04T15:00:00Z" })).toBe("");
    expect(replyBy(waiting(""))).toBe("");
  });
});
