import { beforeEach, describe, expect, it, vi } from "vitest";

// An HQ admin looking at the hub as someone else: who can, who they see, and that nothing gets saved.

const jar = new Map<string, string>();
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));

let signedInAs: string | null = null;
vi.mock("@/auth", () => ({ auth: async () => (signedInAs ? { user: { email: signedInAs, name: "From Google" } } : null) }));

const visits: string[] = [];
vi.mock("@/lib/visits", () => ({ noteVisit: (email: string) => void visits.push(email) }));

const user = (email: string, name: string, role: string, location = "") => ({ email, name, role, location, position: "" });
const settings = {
  users: [
    user("hq@example.com", "Hana Quinn", "admin"),
    user("hq2@example.com", "Hugo Quill", "admin"),
    user("owner@example.com", "Olive Omaha", "franchisee", "Omaha, NE"),
    user("closed@example.com", "Cleo Closed", "franchisee", "Closed, KS"),
    user("editor@example.com", "Eddie Tor", "editor"),
  ],
  locations: [
    { name: "Omaha, NE", displayName: "Omaha", status: "Open" },
    { name: "Closed, KS", displayName: "Closed", status: "Archived" },
  ],
};

async function whoSees(email: string | null, as = "") {
  vi.resetModules();
  signedInAs = email;
  jar.clear();
  visits.length = 0;
  if (as) await (await import("@/lib/view-as")).startViewing(as);
  vi.doMock("@/lib/settings", () => ({ getSettings: async () => settings, getSettingsFresh: async () => settings }));
  const { getViewer } = await import("@/lib/session");
  return getViewer();
}

describe("who the hub is shown to", () => {
  beforeEach(() => {
    vi.stubEnv("HUB_DEMO", "");
    for (const key of ["AUTH_SECRET", "AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET", "HUB_DRIVE_FOLDER_ID"]) vi.stubEnv(key, "x");
    return () => {
      vi.doUnmock("@/lib/settings");
      vi.unstubAllEnvs();
    };
  });

  it("shows an HQ admin the hub as the person they picked, with that person's access and nothing more", async () => {
    expect(await whoSees("hq@example.com", "owner@example.com")).toEqual({
      email: "owner@example.com",
      name: "Olive Omaha",
      location: "Omaha, NE",
      role: "franchisee",
      viewedBy: { email: "hq@example.com", name: "Hana Quinn" },
    });
    expect(await whoSees("hq@example.com", "editor@example.com")).toMatchObject({ role: "editor" });
  });

  it("counts the visit as the admin's, not the other person's", async () => {
    await whoSees("hq@example.com", "owner@example.com");
    expect(visits).toEqual(["hq@example.com"]);
  });

  it("ignores the cookie for everyone who isn't an HQ admin", async () => {
    expect(await whoSees("owner@example.com", "editor@example.com")).toMatchObject({ email: "owner@example.com" });
    expect(await whoSees("editor@example.com", "owner@example.com")).toMatchObject({ email: "editor@example.com" });
    expect(await whoSees("owner@example.com", "hq@example.com")).not.toHaveProperty("viewedBy");
    expect(await whoSees(null, "owner@example.com")).toBeNull();
    expect(await whoSees("stranger@example.com", "owner@example.com")).toBeNull();
  });

  it("goes back to the admin's own view if the other person can't sign in, or is an admin too", async () => {
    for (const as of ["closed@example.com", "gone@example.com", "hq2@example.com"]) {
      const viewer = await whoSees("hq@example.com", as);
      expect(viewer).toMatchObject({ email: "hq@example.com", role: "admin" });
      expect(viewer).not.toHaveProperty("viewedBy");
    }
  });

  it("lets only HQ admins switch, only from the hub itself, and lets them switch back", async () => {
    const press = async (email: string, origin = "https://hub.example.com") => {
      const { POST } = await import("@/app/api/view-as/route");
      const res = await POST(new Request("https://hub.example.com/api/view-as", { method: "POST", headers: { origin }, body: new URLSearchParams({ email }) }));
      return { to: res.headers.get("location"), status: res.status, viewing: jar.get("hub_view_as") };
    };
    await whoSees("hq@example.com");
    expect(await press("owner@example.com", "https://elsewhere.example.com")).toEqual({ to: null, status: 403, viewing: undefined });
    expect(await press("hq2@example.com")).toMatchObject({ to: expect.stringContaining("/admin/people?error="), viewing: undefined });
    expect(await press("editor@example.com")).toEqual({ to: "/editing", status: 303, viewing: "editor@example.com" });
    expect(await press("")).toEqual({ to: "/admin/people", status: 303, viewing: undefined });
    expect(await press("owner@example.com")).toEqual({ to: "/", status: 303, viewing: "owner@example.com" });

    for (const email of ["owner@example.com", "editor@example.com", null]) {
      await whoSees(email);
      expect((await press("owner@example.com")).viewing).toBeUndefined();
    }
  });
});

describe("while viewing as someone", () => {
  beforeEach(() => {
    vi.resetModules();
    jar.clear();
  });

  it("saves, sends and uploads nothing, and works again after switching back", async () => {
    const records = await import("@/lib/records");
    const write = await import("@/lib/sheet-write");
    const { TABS } = await import("@/lib/tabs");
    const uploads = await import("@/lib/uploads");
    const files = await import("@/lib/location-files");
    const { sendEmail } = await import("@/lib/mailer");
    const { startViewing, stopViewing, LOOK_ONLY } = await import("@/lib/view-as");

    const id = await records.addRecord("vendors", { name: "Before" });
    const person = (await write.readRows(TABS.users))[0];
    const everything = async () => JSON.stringify([await records.getRecordsFresh(), await write.readRows(TABS.users)]);
    const before = await everything();

    await startViewing("owner@example.com");
    const tries: Record<string, () => Promise<unknown>> = {
      add: () => records.addRecord("vendors", { name: "New" }),
      put: () => records.putRecord("saved", "s1", { email: "a@example.com", file: "f" }),
      change: () => records.changeRecord("vendors", id, { name: "Changed" }),
      drop: () => records.dropRecord("vendors", id),
      addRow: () => write.appendRow(TABS.users, ["new@example.com"]),
      changeRow: () => write.updateRow(TABS.users, person, ["other@example.com"]),
      removeRow: () => write.deleteRow(TABS.users, person),
      upload: () => uploads.startUpload("folder", { name: "a.mp4", size: 1, type: "video/mp4" }, { email: "a@example.com", name: "A" }, null),
      trash: () => uploads.trashUpload("file", "folder"),
      review: () => uploads.setReview("file", "approved", ""),
      clip: () => uploads.setClipKind("file", "folder", "broll"),
      hideDoc: () => files.setDocFlag("Omaha, NE", "file", "hidden", true),
      trashDoc: () => files.trashDoc("Omaha, NE", "file"),
      email: () => sendEmail({ to: ["a@example.com"], subject: "Hi", body: "Hi" }),
    };
    for (const [name, attempt] of Object.entries(tries)) await expect(attempt(), name).rejects.toThrow(LOOK_ONLY);
    expect(await everything()).toBe(before);

    await stopViewing();
    await records.changeRecord("vendors", id, { name: "After" });
    expect((await records.getRecordsFresh()).vendors.find((v) => v.id === id)?.name).toBe("After");
  });
});
