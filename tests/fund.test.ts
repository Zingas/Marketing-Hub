import { describe, expect, it } from "vitest";
import { checkPlan, chosenTotals, currentCheck, expected, parseRules, throughMonth, forTerritories, monthAt, monthMinimum, monthNumber, readItem, readRules, readStepDown, shortfalls, type Rule } from "@/lib/fund";
import { formatCents, parseCents, storeCents } from "@/lib/money";
import type { Rec } from "@/lib/tables";

const item = (f: Partial<Rec<"fund">>) => ({ id: "x", name: "Item", billing: "One time", chosen: "yes", counts: "", start: "", months: "", ...f }) as Rec<"fund">;
const rule = (f: Partial<Rec<"rules">>) => ({ id: "r", name: "", from: "0", to: "3", basis: "period", digital: "", local: "", total: "", percent: "", ...f }) as Rec<"rules">;
const LAUNCH = "2027-03-01";
const step = { second: 40, more: 20 };

describe("money", () => {
  it("reads amounts the way people type them", () => {
    expect(parseCents("$1,200.50")).toBe(120050);
    expect(parseCents("1200")).toBe(120000);
    expect(parseCents("")).toBeNull();
    expect(parseCents("about 1200")).toBeNull();
    expect(parseCents("-5")).toBeNull();
  });
  it("shows and stores amounts", () => {
    expect(formatCents(120050)).toBe("$1,200.50");
    expect(formatCents(120000)).toBe("$1,200");
    expect(storeCents(120050)).toBe("1200.50");
    expect(storeCents(120000)).toBe("1200");
  });
});

describe("months from launch", () => {
  it("counts the launch month as 1 and the month before as 0", () => {
    expect(monthNumber(LAUNCH, "2027-03")).toBe(1);
    expect(monthNumber(LAUNCH, "2027-02")).toBe(0);
    expect(monthNumber(LAUNCH, "2028-02")).toBe(12);
  });
  it("goes back and forth across a year end", () => {
    for (const n of [-3, 0, 1, 4, 11, 12, 25]) expect(monthNumber(LAUNCH, monthAt(LAUNCH, n))).toBe(n);
    expect(monthAt("2027-01-15", 0)).toBe("2026-12");
  });
  it("counts a launch after the 15th from the next month", () => {
    expect([0, 1, 2, 3].map((n) => monthAt("2027-03-20", n))).toEqual(["2027-03", "2027-04", "2027-05", "2027-06"]);
    expect(monthNumber("2027-03-20", "2027-03")).toBe(0);
    expect(monthAt("2027-01-16", 1)).toBe("2027-02");
    expect(monthAt("2027-01-15", 1)).toBe("2027-01");
    expect(monthAt("2026-12-20", 1)).toBe("2027-01");
    for (const n of [-3, 0, 1, 11, 12, 25]) expect(monthNumber("2026-12-31", monthAt("2026-12-31", n))).toBe(n);
  });
});

describe("minimums by territory", () => {
  it("adds the step-down for the second territory and each one after", () => {
    expect(forTerritories(100_000, 1, step)).toBe(100_000);
    expect(forTerritories(100_000, 2, step)).toBe(140_000);
    expect(forTerritories(100_000, 3, step)).toBe(160_000);
    expect(forTerritories(100_000, 4, step)).toBe(180_000);
  });
  it("treats an unknown count as one territory", () => {
    expect(forTerritories(100_000, 0, step)).toBe(100_000);
  });
  it("charges every territory in full until HQ sets a step-down", () => {
    expect(readStepDown([])).toEqual({ second: 100, more: 100 });
    expect(readStepDown([{ id: "territory.second", value: "0" } as Rec<"options">]).second).toBe(0);
  });
});

describe("fund items", () => {
  it("puts a one-time cost in its month", () => {
    expect(readItem(item({ cost: "2500", start: "2027-04-10" }), LAUNCH).byMonth).toEqual({ "2027-04": 250_000 });
  });
  it("spreads a monthly cost and totals it", () => {
    const i = readItem(item({ cost: "200", billing: "Every month", months: "12", start: "2027-02-01" }), LAUNCH);
    expect(i.total).toBe(240_000);
    expect(Object.keys(i.byMonth)).toHaveLength(12);
    expect(i.byMonth["2028-01"]).toBe(20_000);
  });
  it("counts an item with no date from launch", () => {
    const i = readItem(item({ cost: "100" }), LAUNCH);
    expect(i.undated).toBe(true);
    expect(i.byMonth).toEqual({ "2027-03": 10_000 });
  });
});

describe("checking a plan", () => {
  const rules: Rule[] = readRules([
    rule({ id: "steady", from: "4", to: "12", basis: "month", total: "4000", percent: "10" }),
    rule({ id: "launch", digital: "20000", local: "10000" }),
  ]);
  const check = (items: Rec<"fund">[], spend: Partial<Rec<"spend">>[] = [], territories = 1) =>
    checkPlan({ launch: LAUNCH, territories, rules, step, items: items.map((i) => readItem(i, LAUNCH)), spend: spend as Rec<"spend">[], thisMonth: "2027-04" });

  it("sorts rules by start and adds up a missing total", () => {
    expect(rules.map((r) => r.id)).toEqual(["launch", "steady"]);
    expect(rules[0].total).toBe(3_000_000);
  });
  it("only counts chosen items that HQ lets count, inside the period", () => {
    const [launch] = check([
      item({ cost: "4000", start: "2027-03-05" }),
      item({ cost: "9000", chosen: "" }),
      item({ cost: "700", counts: "no" }),
      item({ cost: "500", start: "2027-08-01" }),
    ]);
    expect(launch.months.map((m) => m.month)).toEqual(["2027-02", "2027-03", "2027-04", "2027-05"]);
    expect(launch.planned.local).toBe(400_000);
    expect(launch.minimum.local).toBe(1_000_000);
  });
  it("only counts the launch months of something paid all year", () => {
    const [launch, steady] = check([item({ cost: "300", billing: "Every month", months: "12", start: "2027-03-01" })]);
    expect(launch.planned.local).toBe(90_000);
    expect(steady.planned.local).toBe(270_000);
  });
  it("counts the fourth month of a late-month launch toward the launch window", () => {
    const launch = "2027-03-20";
    const items = [item({ cost: "300", billing: "Every month", months: "5", start: "2027-02-01" }), item({ cost: "50" })].map((i) => readItem(i, launch));
    const [window, steady] = checkPlan({ launch, territories: 1, rules, step, items, spend: [{ month: "2027-06", paidPlanned: "1900" }] as Rec<"spend">[], thisMonth: "2027-02" });
    expect(window.months.map((m) => m.month)).toEqual(["2027-03", "2027-04", "2027-05", "2027-06"]);
    expect(window.planned).toEqual({ digital: 190_000, local: 125_000, total: 315_000 });
    expect(steady.months[0].month).toBe("2027-07");
  });
  it("scales with territories", () => {
    expect(check([], [], 2)[0].minimum.total).toBe(4_200_000);
  });
  it("uses the percent of revenue when it's more than the set amount", () => {
    const steady = check([], [{ month: "2027-06", revenue: "50000" }])[1];
    expect(monthMinimum(steady, steady.months[0])).toBe(500_000);
    expect(monthMinimum(steady, steady.months[1])).toBe(400_000);
  });
  it("has nothing to check without a launch date", () => {
    expect(checkPlan({ launch: "", territories: 1, rules, step, items: [], spend: [], thisMonth: "2027-04" })).toEqual([]);
  });
});

describe("pasted minimums", () => {
  it("reads rules and the territory step-down, with or without a heading", () => {
    const got = parseRules("Name | From month | To month | period or month | Digital | Local | Total | Percent\nLaunch window | 0 | 3 | period | $14,000 | 10800 | 24800 |\nLater | 25 | | month | | | 2000 | 4%\nSecond territory | 40%\nEach territory after | 20");
    expect(got.rules).toEqual([
      { name: "Launch window", from: "0", to: "3", basis: "period", digital: "14000", local: "10800", total: "24800", percent: "" },
      { name: "Later", from: "25", to: "", basis: "month", digital: "", local: "", total: "2000", percent: "4" },
    ]);
    expect([got.second, got.more]).toEqual(["40", "20"]);
  });
  it("says which line is wrong", () => {
    expect(() => parseRules("Launch window | 3 | 0 | period | 1 | 1 | 2")).toThrow(/months/);
    expect(() => parseRules("Launch window | 0 | 3 | weekly | 1 | 1 | 2")).toThrow(/fourth/);
    expect(() => parseRules("Launch window | 0 | 3 | period | lots | 1 | 2")).toThrow(/amount/);
    expect(() => parseRules("")).toThrow(/nothing/);
  });
});

describe("tallying what's chosen", () => {
  const rules = readRules([rule({ local: "10000", digital: "20000" })]);
  const check = (items: ReturnType<typeof readItem>[], spend: Rec<"spend">[] = []) => checkPlan({ launch: LAUNCH, territories: 1, rules, step, items, spend, thisMonth: "2027-04" });
  it("splits out what falls outside the window and what HQ says doesn't count", () => {
    const items = [
      readItem(item({ cost: "4000", start: "2027-03-05" }), LAUNCH),
      readItem(item({ cost: "500", start: "2028-01-05" }), LAUNCH),
      readItem(item({ cost: "700", start: "2027-03-05", counts: "no" }), LAUNCH),
      readItem(item({ cost: "9000", start: "2027-03-05", chosen: "" }), LAUNCH),
    ];
    const checks = check(items);
    expect(chosenTotals(items, checks)).toEqual({ count: 3, total: 520_000, notCounted: 70_000, outside: 50_000 });
    expect(checks[0].planned.local).toBe(400_000);
  });
  it("uses the plan for a past month nobody has entered yet, and real spending once they have", () => {
    const items = [readItem(item({ cost: "1000", start: "2027-03-05" }), LAUNCH)];
    const march = (spend: Rec<"spend">[]) => check(items, spend)[0].months.find((m) => m.month === "2027-03")!;
    expect(expected(march([]), "2027-04")).toBe(100_000);
    expect(expected(march([{ month: "2027-03", localActual: "250" } as Rec<"spend">]), "2027-04")).toBe(25_000);
  });
  it("finds the stretch a location is in and shows whole years", () => {
    const two = checkPlan({ launch: LAUNCH, territories: 1, rules: readRules([rule({}), rule({ id: "b", from: "4", to: "12", basis: "month" })]), step, items: [], spend: [], thisMonth: "2027-07" });
    expect(currentCheck(two, "2027-07")?.rule.id).toBe("b");
    expect(currentCheck(two, "2026-01")?.rule.id).toBe("r");
    expect(throughMonth(LAUNCH, "2026-12")).toBe(12);
    expect(throughMonth(LAUNCH, "2028-03")).toBe(24);
  });
  it("says which part of a stretch is short, even when the total is met", () => {
    const items = [readItem(item({ cost: "4000", start: "2027-03-05" }), LAUNCH)];
    const [c] = check(items, [{ month: "2027-05", paidPlanned: "40000" } as Rec<"spend">]);
    expect(shortfalls(c, "2027-02")).toEqual([{ what: "Local marketing", cents: 600_000 }]);
  });
});
