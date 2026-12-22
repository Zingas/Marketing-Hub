import { describe, expect, it } from "vitest";
import { costPerAppointment, mondayOf, parseWeeks } from "@/lib/scorecard";

describe("scorecard", () => {
  it("files any day under its Monday", () => {
    expect(mondayOf("2026-12-22")).toBe("2026-12-21");
    expect(mondayOf("2026-12-21")).toBe("2026-12-21");
    expect(mondayOf("2026-12-27")).toBe("2026-12-21");
    expect(mondayOf("2027-01-01")).toBe("2026-12-28");
  });
  it("reads rows copied from a spreadsheet, or typed with commas", () => {
    const want = [{ week: "2026-12-14", leads: "14", appointments: "6", sales: "2", revenue: "15900", spend: "890.50" }];
    expect(parseWeeks("Week of\tLeads\tAppointments\tSales\tSales amount\tSpend\n12/14/2026\t14\t6\t2\t$15,900\t$890.50")).toEqual(want);
    expect(parseWeeks("2026-12-16, 14, 6, 2, 15,900, 890.50")).toEqual(want);
  });
  it("leaves blanks blank and explains what's wrong", () => {
    expect(parseWeeks("2026-12-14 | 9")[0]).toMatchObject({ leads: "9", appointments: "", spend: "" });
    expect(() => parseWeeks("last week, 4")).toThrow(/date/);
    expect(() => parseWeeks("2026-12-14 | many")).toThrow(/leads/);
    expect(() => parseWeeks("2026-12-14 | 1\n2026-12-15 | 2")).toThrow(/twice/);
    expect(() => parseWeeks("")).toThrow(/nothing/);
  });
  it("has no cost per appointment without appointments", () => {
    expect(costPerAppointment({ spend: 90_000, appointments: 6 })).toBe(15_000);
    expect(costPerAppointment({ spend: 90_000, appointments: 0 })).toBeNull();
  });
});
