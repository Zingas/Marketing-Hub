import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeGoogle } from "./fake-google";
import { fakePg, SERVER, sql } from "./test-database";

// Moves the records from the sheets to a real Postgres, and runs the saving code on it.

vi.mock("google-auth-library", () => ({ GoogleAuth: class { getAccessToken = async () => "token"; } }));
vi.mock("pg", () => fakePg());
vi.mock("@vercel/functions", () => ({ attachDatabasePool: () => {} }));

let google: FakeGoogle;

/** A fresh copy of the hub, with nothing remembered. Vercel runs several at once. */
async function copyOfHub() {
  vi.resetModules();
  delete (globalThis as { __hubPool?: unknown }).__hubPool;
  return {
    ...(await import("@/lib/records")),
    settings: await import("@/lib/settings"),
    write: await import("@/lib/sheet-write"),
    people: await import("@/lib/user-admin"),
    scripts: await import("@/lib/script-admin"),
    move: await import("@/lib/move"),
    home: await import("@/lib/records-home"),
    tables: await import("@/lib/db-tables"),
    ...(await import("@/lib/tabs")),
    ...(await import("@/lib/tables")),
  };
}
type Hub = Awaited<ReturnType<typeof copyOfHub>>;

const people = [
  ["owner@example.com", "Olive O'Neil", "Vero Beach, FL", "", "Owner"],
  ["hq@example.com", "HQ", "", "admin", ""],
];

function sheets(users = people) {
  google.addSheet(
    "_Hub Settings",
    ["library"],
    {
      Locations: { columns: 5, rows: [["Location", "Display name", "Launch date", "Territory", "Status"], ["Vero Beach, FL", "Vero Beach", "3/1/2027", "2 territories · 18 ZIPs", "Pre-launch"]] },
      Users: { columns: 5, rows: [["Email", "Name", "Location", "Role", "Position"], users[0], [], ...users.slice(1)] },
      Scripts: { columns: 9, rows: [["Month"], ["2026-12", "Glare", "Line one\n\n\"Line\" two; $1 — ünï", "Note", "", "", "", "Published", "Glare"], ["2026-12", "Awning", "Text", "", "", "", "", "Draft", "Awning"]] },
    },
    "settings",
  );
}

const option = (name: string) => ({ location: "Vero Beach, FL", name, cost: "1000" });

async function movedHub(): Promise<Hub> {
  sheets();
  const hub = await copyOfHub();
  await hub.move.moveToDatabase("Braden", 0);
  google.reads = google.writes = 0;
  return hub;
}

beforeEach(async () => {
  google = new FakeGoogle();
  vi.stubGlobal("fetch", google.fetch);
  vi.stubEnv("HUB_DEMO", "");
  vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_KEY", "{}");
  vi.stubEnv("HUB_DRIVE_FOLDER_ID", "library");
  vi.stubEnv("HUB_UPLOADS_FOLDER_ID", "uploads-drive");
  vi.stubEnv("HUB_RECORDS_SHEET_ID", "");
  vi.stubEnv("HUB_SETTINGS_SHEET_ID", "settings");
  vi.stubEnv("DATABASE_URL", SERVER || "postgres://lite");
  await sql("DROP SCHEMA IF EXISTS hub CASCADE");
});

describe("tables", () => {
  it("gives every kind of record its own table, with no names that clash", async () => {
    const { tables } = await copyOfHub();
    const all = tables.ALL_TABS.map(tables.dbTable);
    expect(new Set([...all.map((t) => t.title), "state"]).size).toBe(all.length + 1);
    for (const t of all) expect(new Set([...t.columns, "row_id", "version", "created_at", "updated_at"]).size).toBe(t.columns.length + 4);
    expect(all.find((t) => t.title === "spend")?.columns).toEqual(["id", "location", "month", "paid_planned", "paid_actual", "local_actual", "revenue", "note", "meta", "google", "simplifi", "agency_fees", "local_other"]);
  });

  it("adds a column the code has gained, and keeps the rows", async () => {
    await (await movedHub()).addRecord("fund", option("A"));
    await sql('ALTER TABLE hub.go_to_market_fund DROP COLUMN "hq_note"');
    const later = await copyOfHub();
    expect((await later.getRecords()).fund).toMatchObject([{ name: "A", hqNote: "" }]);
  });
});

describe("before the move", () => {
  it("keeps using the sheets when a database is connected", async () => {
    sheets();
    const hub = await copyOfHub();
    const id = await hub.addRecord("fund", option("A"));
    expect((await hub.getRecordsFresh()).fund).toMatchObject([{ id, name: "A" }]);
    expect((await hub.settings.getSettings()).users).toHaveLength(2);
    expect(await sql("SELECT * FROM hub.go_to_market_fund")).toEqual([]);
  });
});

describe("the move", () => {
  it("copies both sheets, word for word, and leaves them alone", async () => {
    sheets();
    const hub = await copyOfHub();
    const [a] = [await hub.addRecord("fund", option("=Theatre, \"gold\"")), await hub.addRecord("fund", option("Removed"))];
    await hub.dropRecord("fund", (await hub.getRecordsFresh()).fund[1].id);
    const [settings, records] = [await hub.settings.getSettingsFresh(), await hub.getRecordsFresh()];
    const sheetsBefore = JSON.stringify([...google.sheets]);

    // Two people, one location, two scripts and one fund option. Empty and removed rows stay behind.
    expect(await hub.move.moveToDatabase("Braden", 0)).toBe(6);
    expect(JSON.stringify([...google.sheets])).toBe(sheetsBefore);
    const other = await copyOfHub();
    google.reads = 0;
    expect(await other.settings.getSettings()).toEqual(settings);
    expect(await other.getRecords()).toEqual(records);
    expect((await other.getRecords()).fund.map((r) => r.id)).toEqual([a]);
    expect(google.reads).toBe(0);
    expect(await other.home.homeState()).toMatchObject({ home: "database", by: "Braden" });
  });

  it("copies thousands of rows in order", async () => {
    sheets();
    const links = Array.from({ length: 2_500 }, (_, i) => ["Shop", `Link ${i}`, "", `https://example.com/${i}`, "Open"]);
    google.sheets.get("settings")!.push({ sheetId: 999, title: "Links", columnCount: 5, rows: [["Section"], ...links] });
    const hub = await copyOfHub();
    expect(await hub.move.moveToDatabase("Braden", 0)).toBe(2_505);
    expect((await hub.settings.getSettingsFresh()).links.map((l) => l.title)).toEqual(links.map((l) => l[1]));
  });

  it("happens once", async () => {
    const hub = await movedHub();
    await hub.addRecord("fund", option("After"));
    await expect((await copyOfHub()).move.moveToDatabase("Someone", 0)).rejects.toThrow(/already moved/);
    expect((await hub.getRecordsFresh()).fund).toHaveLength(1);
  });

  it("lets only one of two people start it", async () => {
    sheets();
    const hub = await copyOfHub();
    const both = await Promise.allSettled([hub.move.moveToDatabase("One", 20), hub.move.moveToDatabase("Two", 20)]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect((await hub.settings.getSettingsFresh()).users).toHaveLength(2);
  });

  it("refuses saves while it runs, then takes them", async () => {
    sheets();
    const [one, two] = [await copyOfHub(), await copyOfHub()];
    const moving = one.move.moveToDatabase("Braden", 150);
    await vi.waitFor(async () => expect((await two.home.homeState()).home).toBe("moving"));
    await expect(two.addRecord("fund", option("Mid"))).rejects.toThrow(/moving its records/);
    expect((await two.settings.getSettingsFresh()).users).toHaveLength(2);
    await moving;
    await two.addRecord("fund", option("After"));
    expect((await one.getRecordsFresh()).fund.map((r) => r.name)).toEqual(["After"]);
  });

  it("stays on the sheets if one of them changes during the move", async () => {
    sheets();
    const hub = await copyOfHub();
    let reads = 0;
    google.before = (_, path) => {
      if (path === "settings/values:batchGet" && ++reads === 2) google.tab("settings", "Users").rows.push(["late@example.com", "Late", "", "admin", ""]);
    };
    await expect(hub.move.moveToDatabase("Braden", 0)).rejects.toThrow(/changed during the move/);
    google.before = null;
    expect((await hub.home.homeState()).home).toBe("sheets");
    expect((await hub.settings.getSettingsFresh()).users).toHaveLength(3);
    expect(await sql("SELECT * FROM hub.users")).toEqual([]);
    expect(await hub.move.moveToDatabase("Braden", 0)).toBe(6);
  });

  it("names someone who's listed twice instead of dropping a row", async () => {
    sheets([...people, ["Owner@Example.com", "Again", "", "admin", ""]]);
    const hub = await copyOfHub();
    await expect(hub.move.moveToDatabase("Braden", 0)).rejects.toThrow(/"Owner@Example.com" is in the Users tab of _Hub Settings twice/);
    expect((await hub.home.homeState()).home).toBe("sheets");
  });

  it("won't move an empty settings sheet, or run from a preview", async () => {
    google.addSheet("_Hub Settings", ["library"], {}, "settings");
    const hub = await copyOfHub();
    await expect(hub.move.moveToDatabase("Braden", 0)).rejects.toThrow(/came back empty/);
    vi.stubEnv("VERCEL_ENV", "preview");
    await expect(hub.move.moveToDatabase("Braden", 0)).rejects.toThrow(/preview/);
    vi.stubEnv("VERCEL_ENV", "");
  });

  it("goes back to the sheets when a move died partway", async () => {
    sheets();
    const hub = await copyOfHub();
    await hub.home.homeState();
    await sql("INSERT INTO hub.state (home, since, token) VALUES ('moving', now() - interval '6 minutes', 'dead')");
    await hub.addRecord("fund", option("A"));
    expect(await hub.move.moveToDatabase("Braden", 0)).toBe(6);
    expect((await hub.getRecordsFresh()).fund.map((r) => r.name)).toEqual(["A"]);
  });
});

describe("after the move", () => {
  it("adds, changes, orders and removes without touching Google", async () => {
    const hub = await movedHub();
    const [a, b] = [await hub.addRecord("fund", option("A")), await hub.addRecord("fund", option("B"))];
    await hub.changeRecord("fund", b, { chosen: "yes" });
    await hub.dropRecord("fund", a);
    await hub.putRecord("files", "drive-id", { name: "Patio" });
    await hub.putRecord("files", "drive-id", { ends: "2027-01-01" });
    const now = await hub.getRecordsFresh();
    expect(now.fund.map((r) => [r.id, r.name, r.chosen])).toEqual([[b, "B", "yes"]]);
    expect(now.files).toMatchObject([{ id: "drive-id", name: "Patio", ends: "2027-01-01" }]);
    expect(await sql("SELECT name FROM hub.go_to_market_fund")).toEqual([{ name: "B" }]);

    const [first, second] = (await hub.settings.getSettingsFresh()).allScripts;
    await hub.write.swapRecords(hub.TABS.scripts, first.ref, second.ref);
    expect((await hub.settings.getSettingsFresh()).allScripts.map((s) => s.title)).toEqual([second.title, first.title]);
    await hub.scripts.publishDrafts([second.ref]);
    expect((await hub.settings.getSettingsFresh()).scripts).toHaveLength(2);

    await hub.people.savePerson({ email: "new@example.com", name: "New", role: "franchisee", location: "Vero Beach, FL", position: "Owner" }, "", "hq@example.com");
    await hub.people.deletePerson("owner@example.com", "hq@example.com");
    expect((await hub.settings.getSettingsFresh()).users.map((u) => u.email)).toEqual(["hq@example.com", "new@example.com"]);
    expect([google.reads, google.writes]).toEqual([0, 0]);
  });

  it("shows other copies of the hub a change within seconds, not minutes", async () => {
    const hub = await movedHub();
    const other = await copyOfHub();
    await other.settings.getSettings();
    await hub.people.deletePerson("owner@example.com", "hq@example.com");
    vi.useFakeTimers({ now: Date.now() + 4_000, toFake: ["Date"] });
    expect((await other.settings.getSettings()).users).toHaveLength(1);
    vi.useRealTimers();
  });

  it("refuses a change made from an out-of-date page", async () => {
    const hub = await movedHub();
    const id = await hub.addRecord("fund", option("A"));
    const { ref } = (await hub.getRecords()).fund[0];
    await hub.changeRecord("fund", id, { cost: "2" }, ref);
    await expect(hub.changeRecord("fund", id, { cost: "3" }, ref)).rejects.toThrow(/changed or removed/);
    const rows = await hub.write.readRows(hub.TABS.users);
    await hub.write.deleteRow(hub.TABS.users, rows[0]);
    await expect(hub.write.updateRow(hub.TABS.users, rows[0], people[0])).rejects.toThrow(/changed or removed/);
  });

  it("won't use a row read from the sheet before the move", async () => {
    sheets();
    const hub = await copyOfHub();
    const rows = await hub.write.readRows(hub.TABS.users);
    await hub.move.moveToDatabase("Braden", 0);
    await expect(hub.write.updateRow(hub.TABS.users, rows[0], people[1])).rejects.toThrow(/changed or removed/);
    await expect(hub.write.deleteRow(hub.TABS.users, rows[0])).rejects.toThrow(/changed or removed/);
    expect((await hub.settings.getSettingsFresh()).users).toHaveLength(2);
  });

  it("keeps every one of several saves to the same record made at once", async () => {
    const hub = await movedHub();
    const id = await hub.addRecord("fund", { ...option("A"), note: "" });
    await Promise.all(["x", "y", "z"].map((mark) => hub.changeRecord("fund", id, (old) => ({ note: old.note + mark }))));
    expect([...(await hub.getRecordsFresh()).fund[0].note].sort()).toEqual(["x", "y", "z"]);
  });

  it("ends up with one row when two people add the same thing at once", async () => {
    const hub = await movedHub();
    await Promise.all([hub.putRecord("files", "f", { name: "Patio" }), hub.putRecord("files", "f", { ends: "2027-01-01" })]);
    expect((await hub.getRecordsFresh()).files).toMatchObject([{ id: "f", name: "Patio", ends: "2027-01-01" }]);
    await Promise.all([hub.addRecord("videos", { id: "v", title: "One" }), hub.addRecord("videos", { id: "v", title: "Two" })]);
    expect((await hub.getRecordsFresh()).videos).toHaveLength(1);
    const add = (name: string) => hub.people.savePerson({ email: "twin@example.com", name, role: "admin", location: "", position: "" }, "", "hq@example.com");
    const both = await Promise.allSettled([add("A"), add("B")]);
    expect(both.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
  });

  it("changes nothing if one row of several is out of date", async () => {
    const hub = await movedHub();
    const rows = await hub.write.readRows(hub.TABS.scripts);
    await hub.write.deleteRow(hub.TABS.scripts, rows[1]);
    const changes = rows.map((row) => ({ row, values: row.values.with(1, "Changed") }));
    await expect(hub.write.updateRows(hub.TABS.scripts, changes)).rejects.toThrow(/changed or removed/);
    expect((await hub.write.readRows(hub.TABS.scripts)).map((r) => r.values[1])).toEqual(["Glare"]);
  });

  it("fails rather than falling back to the sheets when the database is down", async () => {
    await movedHub();
    const hub = await copyOfHub();
    const db = await import("@/lib/db");
    const down = vi.spyOn(db, "query").mockRejectedValue(new Error("connection refused"));
    await expect(hub.settings.getSettings()).rejects.toThrow(/refused/);
    await expect(hub.addRecord("fund", option("A"))).rejects.toThrow(/refused/);
    down.mockRestore();
    expect([google.reads, google.writes]).toEqual([0, 0]);
  });
});
