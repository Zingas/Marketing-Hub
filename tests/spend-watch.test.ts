import { describe, expect, it } from "vitest";
import { moneyPlan, optionStatus, spendTotals } from "@/lib/fund";
import { asksFor, creativeBrief, creativeStatus } from "@/lib/creative";
import { launchTallies, localPieces, needAttention, watchLocation } from "@/lib/spend-watch";
import type { Rec } from "@/lib/tables";
import type { HubLocation, HubSettings } from "@/lib/types";

const place = { name: "Vero Beach, FL", displayName: "Vero Beach", launchDate: "2027-03-01", territories: 1, status: "Open" } as HubLocation;
const rules = [
  { id: "launch", name: "Launch window", from: "0", to: "3", basis: "period", digital: "2000", local: "1000", total: "3000" },
  { id: "steady", name: "Months 4 to 12", from: "4", to: "12", basis: "month", total: "1000", percent: "10" },
] as unknown as Rec<"rules">[];
const option = (f: Partial<Rec<"fund">>) => ({ id: "f", location: place.name, name: "Sign", billing: "One time", start: "2027-03-01", chosen: "yes", ...f }) as Rec<"fund">;
const month = (f: Partial<Rec<"spend">>) => ({ id: "s", location: place.name, ...f }) as Rec<"spend">;
const data = (fund: Rec<"fund">[] = [], spend: Rec<"spend">[] = []) => ({ rules, options: [], fund, spend });
const blank = { meta: "", google: "", simplifi: "", agencyFees: "", localOther: "" };

describe("splitting a month's spending", () => {
  it("adds the parts into paid media and local marketing", () => {
    expect(spendTotals({ ...blank, meta: "100.50", google: "50", agencyFees: "600", localOther: "0" })).toEqual({ paidActual: "150.50", localActual: "600" });
  });
  it("keeps an older single amount until its split is filled in", () => {
    expect(spendTotals(blank, { paidActual: "900", localActual: "300" })).toEqual({ paidActual: "900", localActual: "300" });
    expect(spendTotals({ ...blank, meta: "700" }, { paidActual: "900", localActual: "300" })).toEqual({ paidActual: "700", localActual: "300" });
  });
  it("clears the total when the split is cleared", () => {
    expect(spendTotals(blank, { meta: "700", paidActual: "700" }).paidActual).toBe("");
  });
  it("reads the parts over a total that's out of date, and tells a zero from a blank", () => {
    const m = moneyPlan(data([], [month({ month: "2027-06", meta: "400", google: "0", paidActual: "1" })]), place, "2027-07").checks[1].months[0];
    expect([m.paidActual, m.parts.google, m.parts.simplifi, m.entered]).toEqual([40_000, 0, null, true]);
  });
});

describe("where an option stands", () => {
  it("goes from looking to committed to signed", () => {
    expect(optionStatus({ chosen: "", signedOn: "" })).toBe("Looking at it");
    expect(optionStatus({ chosen: "yes", signedOn: "" })).toBe("Committed");
    expect(optionStatus({ chosen: "yes", signedOn: "2027-01-05" })).toBe("Agreement signed");
  });
});

describe("the spend tracker", () => {
  it("doesn't alarm before a launch window is near, then does", () => {
    expect(watchLocation(data(), place, "2026-12").level).toBe("early");
    const near = watchLocation(data(), place, "2027-01");
    expect(near.level).toBe("short");
    expect(near.reasons.map((r) => r.text)).toEqual(["Launch window: paid media is $2,000 under the $2,000 minimum.", "Launch window: local marketing is $1,000 under the $1,000 minimum."]);
  });
  it("is close within 10% and on track at the minimum", () => {
    const paid = month({ month: "2027-03", paidPlanned: "2000" });
    expect(watchLocation(data([option({ cost: "900" })], [paid]), place, "2027-02").level).toBe("close");
    expect(watchLocation(data([option({ cost: "899" })], [paid]), place, "2027-02").level).toBe("short");
    expect(watchLocation(data([option({ cost: "1000" })], [paid]), place, "2027-02").level).toBe("ok");
  });
  it("asks for missing months instead of judging a finished window without them", () => {
    const w = watchLocation(data([], [month({ month: "2027-06", meta: "1000" })]), place, "2027-06");
    expect(w.level).toBe("missing");
    expect(w.reasons.map((r) => r.text)).toEqual(["Nothing entered for March 2027, April 2027, May 2027."]);
  });
  it("checks each finished month against the dollar floor or the percent, whichever is more", () => {
    const spend = ["2027-06", "2027-07", "2027-08", "2027-09"].map((m) => month({ month: m, meta: "1000", revenue: "8000" }));
    expect(watchLocation(data([], spend), place, "2027-09").level).toBe("ok");
    spend[1] = { ...spend[1], revenue: "20000" };
    expect(watchLocation(data([], spend), place, "2027-09").reasons).toEqual([{ level: "short", text: "July 2027 was $1,000 under the $2,000 minimum." }]);
  });
  it("says so when revenue is missing", () => {
    const spend = ["2027-06", "2027-07"].map((m) => month({ month: m, meta: "1000" }));
    expect(watchLocation(data([], spend), place, "2027-07").notes.join()).toMatch(/Net revenue isn't entered for June 2027/);
  });
  it("counts what's looked at, committed and signed", () => {
    const w = watchLocation(data([option({ cost: "5", chosen: "" }), option({ cost: "7" }), option({ cost: "9", signedOn: "2027-01-02" })]), place, "2026-12");
    expect([w.looked, w.committed, w.signed]).toEqual([3, { count: 2, cents: 1600 }, { count: 1, cents: 900 }]);
  });
  it("needs a launch date, and leaves archived locations out of the count", () => {
    expect(watchLocation(data(), { ...place, launchDate: "" }, "2027-02").level).toBe("setup");
    const settings = { users: [], locations: [place, { ...place, name: "Old", status: "Archived" }] } as unknown as HubSettings;
    expect(needAttention(settings, data(), "2027-02")).toBe(1);
  });
});

describe("local pieces and the tally", () => {
  const fund = [
    option({ id: "late", name: "Late", cost: "300", start: "2027-05-02" }),
    option({ id: "maybe", name: "Maybe", cost: "50", chosen: "" }),
    option({ id: "over", name: "Over", cost: "70", start: "2027-02-01" }),
    option({ id: "long", name: "Long", cost: "100", billing: "Every month", months: "6", start: "2027-04-01", signedOn: "2027-01-02" }),
  ];
  it("lists what's chosen and not over, soonest first", () => {
    expect(localPieces([watchLocation(data(fund), place, "2027-03")], "2027-03").map((p) => p.option.id)).toEqual(["long", "late"]);
  });
  it("only counts the launch months", () => {
    const [t] = launchTallies([watchLocation(data(fund, [month({ month: "2027-03", meta: "40", agencyFees: "9" })]), place, "2027-03")]);
    expect([t.check.planned.local, t.signed, t.check.actual.total, t.check.actual.local]).toEqual([57_000, 20_000, 4900, 900]);
  });
});

describe("creative for an option", () => {
  it("puts the whole brief in the request", () => {
    const b = creativeBrief({ name: "Island magazine", contact: "Dana" }, { piece: "Magazine or print ad", size: "Half page", quantity: "", words: "Shade" });
    expect(b).toEqual({ kind: "Local ad", title: "Magazine or print ad: Island magazine", details: "For Island magazine, on the go-to-market plan.\nSize or specs: Half page\nContact there: Dana\nWhat it should say:\nShade" });
  });
  it("says where it stands", () => {
    const ask = (status: string, fund = "a") => ({ fund, status, neededBy: "" });
    expect(creativeStatus([])).toBe("None asked for");
    expect(creativeStatus([ask("Declined")])).toBe("None asked for");
    expect(creativeStatus([ask("Done"), ask("New")])).toBe("1 of 2 still to make");
    expect(creativeStatus([ask("Done")])).toBe("Done");
    expect(asksFor([ask("New"), ask("New", "b")], "b")).toHaveLength(1);
  });
});
