import { beforeEach, describe, expect, it, vi } from "vitest";
import { fakePg, SERVER, sql } from "./test-database";

// The sign-in log, on a real Postgres.

/** What the hub does once a page has been sent. */
let later: Promise<unknown>[] = [];
vi.mock("next/server", () => ({ after: (work: () => Promise<unknown>) => void later.push(work()) }));
vi.mock("pg", () => fakePg());
vi.mock("@vercel/functions", () => ({ attachDatabasePool: () => {} }));

/** A fresh copy of the hub, with nothing remembered. Vercel runs several at once. */
async function copyOfHub() {
  vi.resetModules();
  delete (globalThis as { __hubPool?: unknown }).__hubPool;
  return import("@/lib/visits");
}

const at = (time: string) => vi.setSystemTime(new Date(time));
const settle = () => Promise.all(later.splice(0));

beforeEach(async () => {
  later = [];
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubEnv("HUB_DEMO", "");
  vi.stubEnv("GOOGLE_SERVICE_ACCOUNT_KEY", "{}");
  vi.stubEnv("VERCEL_ENV", "production");
  vi.stubEnv("DATABASE_URL", SERVER || "postgres://lite");
  await sql("DROP SCHEMA IF EXISTS hub CASCADE");
  return () => vi.useRealTimers();
});

describe("the sign-in log", () => {
  it("keeps one line per person per day, with the sign-in and the first and last time", async () => {
    const hub = await copyOfHub();
    at("2026-12-31T18:00:00Z");
    hub.noteSignIn("Owner@Example.com");
    hub.noteVisit("owner@example.com");
    at("2026-12-31T20:30:00Z");
    hub.noteVisit("owner@example.com");
    await settle();
    at("2027-01-02T15:00:00Z");
    hub.noteVisit("owner@example.com");
    await settle();

    expect(await hub.listVisits("")).toEqual([
      { email: "owner@example.com", day: "2027-01-02", firstAt: new Date("2027-01-02T15:00:00Z"), lastAt: new Date("2027-01-02T15:00:00Z"), signedInAt: null },
      { email: "owner@example.com", day: "2026-12-31", firstAt: new Date("2026-12-31T18:00:00Z"), lastAt: new Date("2026-12-31T20:30:00Z"), signedInAt: new Date("2026-12-31T18:00:00Z") },
    ]);
    expect((await hub.listVisits("2027-01-01")).map((v) => v.day)).toEqual(["2027-01-02"]);
    expect(await hub.lastVisits()).toEqual({ began: "2026-12-31", last: new Map([["owner@example.com", new Date("2027-01-02T15:00:00Z")]]) });
  });

  it("goes by the day in Eastern time", async () => {
    const hub = await copyOfHub();
    at("2027-01-01T03:00:00Z"); // 10 PM on December 31
    hub.noteVisit("a@example.com");
    await settle();
    expect((await hub.listVisits(""))[0].day).toBe("2026-12-31");
  });

  it("saves a visit every few minutes at most, and copies of the hub share a line", async () => {
    const [one, two] = [await copyOfHub(), await copyOfHub()];
    at("2026-12-31T18:00:00Z");
    for (let i = 0; i < 20; i++) one.noteVisit("a@example.com");
    expect(later).toHaveLength(1);
    at("2026-12-31T18:02:00Z");
    two.noteVisit("a@example.com");
    one.noteVisit("a@example.com");
    expect(later).toHaveLength(2);
    await settle();
    expect(await two.listVisits("")).toMatchObject([{ firstAt: new Date("2026-12-31T18:00:00Z"), lastAt: new Date("2026-12-31T18:02:00Z") }]);
  });

  it("adds its table to a database that's already in use, and leaves the rest alone", async () => {
    const before = await copyOfHub();
    await before.listVisits("");
    await sql("INSERT INTO hub.users (email) VALUES ('owner@example.com')");
    await sql("DROP TABLE hub.visits");
    expect(await (await copyOfHub()).listVisits("")).toEqual([]);
    expect(await sql("SELECT email FROM hub.users")).toEqual([{ email: "owner@example.com" }]);
  });

  it("never gets in the way when the database has a problem", async () => {
    const hub = await copyOfHub();
    await hub.listVisits("");
    await sql("DROP TABLE hub.visits");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    hub.noteSignIn("a@example.com");
    hub.noteVisit("a@example.com");
    await expect(settle()).resolves.toBeDefined();
    expect(log).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });

  it("leaves out previews, and does nothing without a database", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    (await copyOfHub()).noteVisit("a@example.com");
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("DATABASE_URL", "");
    const hub = await copyOfHub();
    hub.noteVisit("a@example.com");
    hub.noteSignIn("a@example.com");
    expect(later).toHaveLength(0);
    expect(hub.visitsKept()).toBe(false);
  });
});
