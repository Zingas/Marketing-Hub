import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Viewer } from "@/lib/types";
import { FakeGoogle } from "./fake-google";

// A clip's whole trip, from upload to posted, run against a stand-in for Google.

vi.mock("google-auth-library", () => ({ GoogleAuth: class { getAccessToken = async () => "token"; } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "hub.example.com" }) }));

const MONTH = "2026-12";
const VERO = "Vero Beach, FL";
let google: FakeGoogle;
let sent: { to: string; subject: string }[];

const person = (role: Viewer["role"], location = "", name: string = role): Viewer => ({ email: `${role}@example.com`, name, role, location });
const owner = person("franchisee", VERO, "Taylor");

async function hub() {
  vi.resetModules();
  return {
    ...(await import("@/lib/uploads")),
    ...(await import("@/lib/videos")),
    ...(await import("@/lib/outbox")),
    ...(await import("@/lib/social")),
    getSettings: (await import("@/lib/settings")).getSettings,
    records: await import("@/lib/records"),
  };
}
type Hub = Awaited<ReturnType<typeof hub>>;

beforeEach(() => {
  google = new FakeGoogle();
  sent = [];
  google.addSheet(
    "_Hub Settings",
    ["library"],
    {
      Locations: { columns: 5, rows: [["Location", "Display name", "Launch date", "Territory", "Status"], [VERO, "Vero Beach", "2026-06-01", "", "Open"], ["Nashville, TN", "Nashville", "2027-03-01", "", "Pre-launch"]] },
      Users: { columns: 5, rows: [["Email", "Name", "Location", "Role", "Position"], ["taylor@example.com", "Taylor", VERO, "", "Owner"], ["sam@example.com", "Sam", "Nashville, TN", "", "Owner"]] },
      Scripts: { columns: 9, rows: [["Month", "Title", "Script", "Filming notes", "Length", "Example link", "Location", "Status", "Folder"], [MONTH, "What's new?", "Hi from [town].", "", "30 seconds", "", "", "", ""]] },
    },
    "settings",
  );
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    if (!String(input).startsWith("https://api.sendgrid.com/")) return google.fetch(input, init);
    const mail = JSON.parse(String(init!.body));
    sent.push({ to: mail.personalizations[0].to.map((t: { email: string }) => t.email).join(", "), subject: mail.subject });
    return new Response(null, { status: 202 });
  });
  const set = { HUB_DEMO: "", GOOGLE_SERVICE_ACCOUNT_KEY: "{}", HUB_DRIVE_FOLDER_ID: "library", HUB_UPLOADS_FOLDER_ID: "uploads", HUB_SETTINGS_SHEET_ID: "settings", HUB_URL: "https://hub.example.com", SENDGRID_API_KEY: "key", HUB_EMAIL_FROM: "hub@example.com" };
  for (const [k, v] of Object.entries(set)) vi.stubEnv(k, v);
});

async function upload(h: Hub, folder: string, name: string, extra = {}) {
  const session = await h.startUpload(folder, { name, size: 6, type: "video/mp4" }, owner, "https://hub.example.com", extra);
  expect(await h.sendChunk(session, new ArrayBuffer(4), "bytes 0-3/6")).toEqual({ done: false, nextOffset: 4 });
  expect((await h.sendChunk(session, new ArrayBuffer(2), "bytes 4-5/6")).done).toBe(true);
}

async function film(h: Hub, name = "clip.mp4") {
  const settings = await h.getSettings();
  const target = await h.resolveTarget(owner, { month: MONTH, script: settings.scripts[0].id, location: null });
  if (!target.ok) throw new Error(target.message);
  await upload(h, target.folderId, name, { clip: "talking" });
  return { settings, folder: target.folderId, clip: (await h.listUploads(target.folderId))[0] };
}

describe("clips", () => {
  it("lands in the script's folder, which the location can open in Drive", async () => {
    const h = await hub();
    const { clip, folder } = await film(h);
    expect(google.pathOf(clip.id)).toMatch(/^Vero Beach, FL\/2026-12 December\/What.s new.?\/clip\.mp4$/);
    expect(clip).toMatchObject({ clip: "talking", uploadedBy: "Taylor", size: 6 });
    const place = [...google.files.values()].find((f) => f.name === VERO)!;
    expect(place.permissions.map((p) => p.emailAddress).filter(Boolean)).toEqual(["taylor@example.com"]);
    expect(await h.setClipKind(clip.id, folder, "broll")).toBe(true);
    expect((await h.findUpload(clip.id))?.clip).toBe("broll");
  });

  it("can be watched by its own location, and by editors once it's approved", async () => {
    const h = await hub();
    const { clip } = await film(h);
    const may = async (v: Viewer) => h.mayWatch(v, (await h.findUpload(clip.id))!);
    expect(await may(owner)).toBe(true);
    expect(await may(person("franchisee", "Nashville, TN"))).toBe(false);
    expect(await may(person("editor"))).toBe(false);
    await h.setReview(clip.id, "approved", "");
    expect(await may(person("editor"))).toBe(true);
  });

  it("isn't found if it's a file from somewhere else in Drive", async () => {
    const h = await hub();
    const stray = google.addFile({ name: "payroll.xlsx", parents: ["someone-elses-folder"] });
    expect(await h.findUpload(stray)).toBeNull();
    expect(await h.setReview(stray, "approved", "")).toBeNull();
  });

  it("keeps job photos with their details, by location", async () => {
    const h = await hub();
    const job = { location: VERO, product: "Motorized screens", town: "O'Brien's Point", moment: "After", consentBy: "Taylor" };
    await upload(h, await h.jobsFolder(VERO, MONTH, []), "after.mp4", { clip: "broll", job });
    expect(await h.listJobs(VERO)).toMatchObject([{ name: "after.mp4", job }]);
    expect(await h.listJobs(null)).toHaveLength(1);
    expect(await h.listJobs("Nashville, TN")).toEqual([]);
  });
});

describe("from review to posted", () => {
  it("goes on the board when approved, and comes off if that's taken back", async () => {
    const h = await hub();
    const { settings, clip } = await film(h);
    await h.updateBoard(settings, (await h.setReview(clip.id, "approved", ""))!);
    expect((await h.records.getRecordsFresh()).videos).toMatchObject([{ location: VERO, month: MONTH, title: "What's new?", stage: "Approved" }]);
    await h.updateBoard(settings, (await h.setReview(clip.id, null, ""))!);
    expect((await h.records.getRecordsFresh()).videos).toEqual([]);
  });

  it("keeps the finished video from the location until HQ says it's ready", async () => {
    const h = await hub();
    const { settings, clip } = await film(h);
    await h.updateBoard(settings, (await h.setReview(clip.id, "approved", ""))!);
    let records = await h.records.getRecordsFresh();
    const [{ id }] = records.videos;
    expect((await h.approvedClips(settings, records.videos[0])).clips.map((c) => c.name)).toEqual(["clip.mp4"]);

    await upload(h, await h.finishedFolder(records.videos[0]), "cut 1.mp4");
    await h.cutUploaded(id, person("editor", "", "Morgan"));
    records = await h.records.getRecordsFresh();
    const [cut] = records.videos;
    expect(cut).toMatchObject({ stage: "Editing", owner: "Morgan", fileName: "cut 1.mp4" });
    expect(google.pathOf(cut.file)).toMatch(/^_Finished videos\/Vero Beach, FL\//);
    expect(h.mayWatch(owner, (await h.findUpload(cut.file))!)).toBe(false);
    expect(h.mayWatchVideo(owner, cut, records)).toBe(false);

    await h.saveVideo(id, cut.ref, { stage: "Ready", owner: "Morgan", due: "", caption: "Shade in minutes", note: "" });
    records = await h.records.getRecordsFresh();
    expect(h.mayWatchVideo(owner, records.videos[0], records)).toBe(true);
    expect(h.mayWatchVideo(person("franchisee", "Nashville, TN"), records.videos[0], records)).toBe(false);
    await expect(h.markPosted(id, person("franchisee", "Nashville, TN"), "")).rejects.toThrow(/another location/);
    expect(await h.markPosted(id, owner, "https://example.com/p/1")).toMatchObject({ stage: "Posted", postedBy: "Taylor" });
  });

  it("waits for a new cut to show up instead of keeping the old one", async () => {
    const h = await hub();
    const { settings, clip } = await film(h);
    await h.updateBoard(settings, (await h.setReview(clip.id, "approved", ""))!);
    const [video] = (await h.records.getRecordsFresh()).videos;
    const folder = await h.finishedFolder(video);
    await upload(h, folder, "cut 1.mp4");
    await h.cutUploaded(video.id, owner);
    await upload(h, folder, "cut 2.mp4");
    // Google doesn't list the new file for the first half second.
    const late = [...google.files.values()].find((f) => f.name === "cut 2.mp4")!;
    late.trashed = true;
    setTimeout(() => (late.trashed = false), 500);
    expect((await h.cutUploaded(video.id, owner)).fileName).toBe("cut 2.mp4");
  });
});

describe("emails", () => {
  const ask = async (h: Hub) => {
    const { settings, clip } = await film(h);
    await h.reshootAsked(settings, { id: clip.id, name: clip.name, location: VERO, month: MONTH, script: "What's new?", note: "Face the window" });
    return (await h.records.getRecordsFresh()).outbox[0];
  };

  it("waits for HQ to press Send, then goes to the owner once", async () => {
    const h = await hub();
    const email = await ask(h);
    expect(email).toMatchObject({ status: "Waiting", to: "taylor@example.com" });
    expect(email.body).toContain("Face the window");
    expect(email.body).toContain(`https://hub.example.com/videos?month=${MONTH}#clip-`);
    expect(sent).toEqual([]);
    await h.sendHeld(email.id);
    await expect(h.sendHeld(email.id)).rejects.toThrow(/already sent/);
    expect(sent).toEqual([{ to: "taylor@example.com", subject: 'One more take for "What\'s new?"' }]);
  });

  it("goes out on its own only for a kind HQ has switched on", async () => {
    const h = await hub();
    await h.records.putRecord("options", h.autoOption("reshoot"), { value: "yes" });
    await ask(h);
    expect(sent).toHaveLength(1);
    await h.scriptsPosted([{ month: MONTH, locations: [] }]);
    expect(sent).toHaveLength(1);
    expect((await h.records.getRecordsFresh()).outbox.filter((e) => e.kind === "scripts").map((e) => [e.location, e.status])).toEqual([["Nashville, TN", "Waiting"], [VERO, "Waiting"]]);
  });

  it("writes last month's report email once, for open locations only", async () => {
    const h = await hub();
    expect(await h.reportsReady("2026-11")).toBe(1);
    expect(await h.reportsReady("2026-11")).toBe(0);
    expect(sent).toEqual([]);
  });
});
