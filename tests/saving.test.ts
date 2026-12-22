import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGoogle } from "./fake-google";

// Runs the real saving code against a stand-in for Google (tests/fake-google.ts).

vi.mock("google-auth-library", () => ({ GoogleAuth: class { getAccessToken = async () => "token"; } }));

const UPLOADS = "uploads-drive";
let google: FakeGoogle;

/** A fresh copy of the hub, with nothing remembered. Vercel runs several at once. */
async function copyOfHub() {
  vi.resetModules();
  return { ...(await import("@/lib/records")), ...(await import("@/lib/tables")), settings: await import("@/lib/settings"), write: await import("@/lib/sheet-write"), tabs: await import("@/lib/tabs") };
}

const recordsSheet = () => [...google.files.values()].filter((f) => f.name === "_Hub Records" && !f.trashed);

beforeEach(() => {
  google = new FakeGoogle();
  vi.stubGlobal("fetch", google.fetch);
  vi.stubEnv("HUB_DEMO", "");
  vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_KEY", "{}");
  vi.stubEnv("HUB_DRIVE_FOLDER_ID", "library");
  vi.stubEnv("HUB_UPLOADS_FOLDER_ID", UPLOADS);
  vi.stubEnv("HUB_RECORDS_SHEET_ID", "");
  vi.stubEnv("HUB_SETTINGS_SHEET_ID", "settings");
});

const option = (name: string, cost = "1000") => ({ location: "Vero Beach, FL", name, kind: "Sponsorship", cost, billing: "One time" });

describe("private records", () => {
  it("reads as empty before there's a sheet, and doesn't make one", async () => {
    const hub = await copyOfHub();
    expect((await hub.getRecords()).fund).toEqual([]);
    expect(recordsSheet()).toHaveLength(0);
  });

  it("makes the sheet on the first save, in the uploads drive, and reads the record back", async () => {
    const hub = await copyOfHub();
    const id = await hub.addRecord("fund", { ...option("=Theatre, \"gold\" level"), chosen: "yes" });
    expect(recordsSheet().map((f) => f.parents)).toEqual([[UPLOADS]]);
    const other = await copyOfHub();
    expect((await other.getRecords()).fund).toMatchObject([{ id, name: "=Theatre, \"gold\" level", cost: "1000", chosen: "yes", location: "Vero Beach, FL" }]);
  });

  it("changes, adds or removes one record and leaves the rest alone", async () => {
    const hub = await copyOfHub();
    const [a, b, c] = [await hub.addRecord("fund", option("A")), await hub.addRecord("fund", option("B")), await hub.addRecord("fund", option("C"))];
    await hub.changeRecord("fund", b, { chosen: "yes" });
    await hub.dropRecord("fund", a);
    await hub.changeRecord("fund", c, { cost: "5" });
    const d = await hub.addRecord("fund", option("D"));
    await hub.putRecord("files", "drive-id", { name: "Patio" });
    await hub.putRecord("files", "drive-id", { ends: "2027-01-01" });
    const now = await hub.getRecordsFresh();
    expect(now.fund.map((r) => [r.id, r.name, r.cost, r.chosen])).toEqual([[b, "B", "1000", "yes"], [c, "C", "5", ""], [d, "D", "1000", ""]]);
    expect(now.files).toMatchObject([{ id: "drive-id", name: "Patio", ends: "2027-01-01" }]);
  });

  it("refuses a change made from an out-of-date page, and an empty id", async () => {
    const hub = await copyOfHub();
    const id = await hub.addRecord("fund", option("A"));
    const { ref } = (await hub.getRecords()).fund[0];
    await hub.changeRecord("fund", id, { cost: "2" }, ref);
    await expect(hub.changeRecord("fund", id, { cost: "3" }, ref)).rejects.toThrow(/changed or removed/);
    await hub.dropRecord("fund", id);
    await expect(hub.changeRecord("fund", "", { cost: "3" })).rejects.toThrow(/changed or removed/);
    await expect(hub.dropRecord("fund", id)).rejects.toThrow(/changed or removed/);
    expect((await hub.getRecordsFresh()).fund).toEqual([]);
  });

  it("keeps two people's saves apart when one removes a record while the other saves", async () => {
    const [one, two] = [await copyOfHub(), await copyOfHub()];
    const a = await one.addRecord("fund", option("A"));
    const b = await one.addRecord("fund", option("B"));
    const c = await one.addRecord("fund", option("C"));
    await two.changeRecord("fund", c, { note: "warm up" });
    // Just before the change to B is written, someone else removes A.
    let removed = false;
    google.before = async (method, path) => {
      if (method !== "POST" || !path.endsWith("/values:batchUpdate") || removed) return;
      removed = true;
      await one.dropRecord("fund", a);
    };
    await two.changeRecord("fund", b, { chosen: "yes" });
    google.before = null;
    expect((await one.getRecordsFresh()).fund.map((r) => [r.name, r.chosen])).toEqual([["B", "yes"], ["C", ""]]);
  });

  it("won't read or save to a sheet anyone with the link can open", async () => {
    const id = google.addSheet("_Hub Records", [UPLOADS]);
    google.files.get(id)!.permissions.push({ type: "anyone" });
    const hub = await copyOfHub();
    await expect(hub.getRecords()).rejects.toThrow(/Restricted/);
    await expect(hub.addRecord("fund", option("A"))).rejects.toThrow(/Restricted/);
    expect(google.sheets.get(id)).toEqual([]);
  });

  it("ends up with one sheet and one tab when two copies start at the same moment", async () => {
    const [one, two] = [await copyOfHub(), await copyOfHub()];
    await Promise.all([one.addRecord("fund", option("A")), two.addRecord("fund", option("B"))]);
    expect(recordsSheet()).toHaveLength(1);
    expect((await one.getRecordsFresh()).fund.map((r) => r.name).sort()).toEqual(["A", "B"]);
  });

  it("gets every tab ready without passing Google's 60 reads or 60 writes a minute", async () => {
    const hub = await copyOfHub();
    await hub.prepareRecords();
    const [{ id }] = recordsSheet();
    for (const key of hub.TABLE_KEYS) expect(google.tab(id, hub.TABLES[key].title).rows[0]).toEqual([...hub.TABLES[key].headers]);
    expect(google.reads).toBeLessThan(60);
    expect(google.writes).toBeLessThan(60);
    google.reads = 0;
    await hub.getRecords();
    expect(google.reads).toBeLessThanOrEqual(2);
  });
});

describe("the settings sheet as it is today", () => {
  // The columns the hub had before roles, blanks and announcement audiences.
  beforeEach(() => {
    google.addSheet(
      "_Hub Settings",
      ["library"],
      {
        Locations: { columns: 5, rows: [["Location", "Display name", "Launch date", "Territory", "Status"], ["Vero Beach, FL", "Vero Beach", "2027-03-01", "2 territories · 18 ZIPs", "Pre-launch"]] },
        Users: { columns: 5, rows: [["Email", "Name", "Location", "Role", "Position"], ["owner@example.com", "Owner", "Vero Beach, FL", "", "Owner"], ["hq@example.com", "HQ", "", "admin", ""]] },
        Announcements: { columns: 4, rows: [["Date", "Title", "Message", "Link"], ["2026-12-01", "Hello", "Text", ""]] },
      },
      "settings",
    );
  });

  it("reads older, narrower tabs", async () => {
    const { settings } = await copyOfHub();
    const now = await settings.getSettings();
    expect(now.locations).toMatchObject([{ name: "Vero Beach, FL", town: "Vero Beach", territories: 2, launchDate: "2027-03-01" }]);
    expect(now.users.map((u) => u.role)).toEqual(["franchisee", "admin"]);
    expect(now.announcements).toMatchObject([{ title: "Hello", audience: "", id: "2026-12-01-hello" }]);
  });

  it("adds the new columns the first time it saves, and keeps what was there", async () => {
    const { settings, write, tabs } = await copyOfHub();
    const rows = await write.readRows(tabs.TABS.locations);
    await write.updateRow(tabs.TABS.locations, rows[0].row, [...rows[0].values.slice(0, 5), "Vero", "Central Beach", "2"]);
    expect(google.tab("settings", "Locations").columnCount).toBe(8);
    expect(google.tab("settings", "Locations").rows[0]).toEqual([...tabs.TABS.locations.headers]);
    expect((await settings.getSettings()).locations).toMatchObject([{ displayName: "Vero Beach", neighborhood: "Central Beach", territories: 2 }]);
    await write.appendRow(tabs.TABS.announcements, ["2026-12-22", "New", "Text", "", "Pre-launch", "abc"]);
    expect((await settings.getSettingsFresh()).announcements.map((a) => [a.title, a.audience])).toEqual([["New", "Pre-launch"], ["Hello", ""]]);
  });
});
