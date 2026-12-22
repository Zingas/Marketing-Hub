import { describe, expect, it } from "vitest";
import { readAnswer } from "@/lib/ask";
import { hubSources, searchSources } from "@/lib/ask-sources";
import { getLibrary } from "@/lib/library";
import { findLocation } from "@/lib/locations";
import { getRecords } from "@/lib/records";
import { getSettings } from "@/lib/settings";
import { readSuggestions } from "@/lib/suggest";
import type { Viewer } from "@/lib/types";

const people = {
  owner: { email: "o@example.com", name: "Owner", role: "franchisee", location: "Vero Beach, FL" },
  manager: { email: "m@example.com", name: "Manager", role: "manager", location: "Vero Beach, FL" },
} as unknown as Record<string, Viewer>;

async function sourcesFor(who: string) {
  const [settings, records, library] = await Promise.all([getSettings(), getRecords(), getLibrary()]);
  const viewer = people[who];
  return hubSources({ viewer, settings, records, library, place: findLocation(settings, viewer.location), today: "2026-12-22" });
}

describe("what Ask the hub answers from", () => {
  it("only shows money to people who can see it", async () => {
    const owner = await sourcesFor("owner");
    const manager = await sourcesFor("manager");
    expect(owner.some((s) => s.href === "/fund")).toBe(true);
    expect(manager.some((s) => s.href === "/fund")).toBe(false);
    expect(JSON.stringify(manager)).not.toMatch(/minimum/);
  });
  it("never includes another location's people or requests", async () => {
    const [records, owner] = [await getRecords(), JSON.stringify(await sourcesFor("owner"))];
    const others = records.requests.filter((r) => !/^vero/i.test(r.location));
    for (const r of others) expect(owner).not.toContain(r.title);
    expect(others.length + records.requests.length).toBeGreaterThan(0);
  });
  it("leaves out photo file names HQ hasn't checked", async () => {
    const owner = JSON.stringify(await sourcesFor("owner"));
    expect(owner).not.toContain("Awning extended over deck");
    expect(owner).toContain("Door Hanger");
  });
  it("finds passages without AI", async () => {
    const found = searchSources(await sourcesFor("owner"), "Which logo goes on a dark background?");
    expect(found[0].href).toBe("/brand#logo-heading");
    expect(searchSources(await sourcesFor("owner"), "what is the")).toEqual([]);
  });
});

describe("reading AI replies", () => {
  it("numbers sources in the order they're used and drops links outside the hub", () => {
    const at = (source: string, title: string) => ({ type: "search_result_location" as const, source, title, cited_text: "x  y", start_block_index: 0, end_block_index: 1, search_result_index: 0 });
    const answer = readAnswer(
      [
        { type: "text", text: "Gold on dark.", citations: [at("/brand#logo-heading", "Logo"), at("https://evil.example", "Bad"), at("//evil.example", "Bad")] },
        { type: "text", text: " Then print.", citations: [at("/shop", "Shop"), at("/brand#logo-heading", "Logo")] },
        { type: "text", text: " Ok.", citations: null },
      ],
      null,
    );
    expect(answer.sources.map((s) => s.href)).toEqual(["/brand#logo-heading", "/shop"]);
    expect(answer.parts.map((p) => p.from)).toEqual([[1], [2, 1], []]);
    expect(answer.sources[0].quote).toBe("x y");
  });
  it("keeps only suggestions that fit", () => {
    const reply = JSON.stringify({ files: [{ number: 1, name: " Pergola  over a pool ", products: ["Louvered pergolas", "Hot tubs"], setting: "Pool" }, { number: 1, name: "Again", products: [], setting: "Pool" }, { number: 9, name: "Nobody", products: [], setting: "Pool" }, { number: 2, name: "", products: [], setting: "Moon" }] });
    expect(readSuggestions(reply, ["a", "b"])).toEqual([{ file: "a", name: "Pergola over a pool", products: ["Louvered pergolas"], setting: "Pool" }]);
    expect(() => readSuggestions("{", ["a"])).toThrow(/readable/);
  });
});
