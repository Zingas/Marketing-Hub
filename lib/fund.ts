import { nextMonth } from "./months";
import { centsOr0, parseCents, storeCents } from "./money";
import { sameName } from "./names";
import type { Rec, Records } from "./tables";
import type { HubLocation } from "./types";

// The go-to-market fund: what a location plans to spend, month by month, against the minimum
// its franchise agreement sets. Pure math, shared by the pages and tested in tests/fund.test.ts.
//
// Months are counted from launch. Month 1 is the month the location opens, or the next month
// if it opens after the 15th. Month 0 is the month before. All money is in whole cents.

export const FUND_KINDS = ["Sponsorship", "Magazine or print ad", "Direct mail", "Home show or event", "Signs and wraps", "Local service or agency fee", "Membership or networking", "Something else"] as const;
export const BILLING = ["One time", "Every month"] as const;

/** One stretch of time with a minimum, as HQ entered it for a single territory. */
export interface Rule {
  id: string;
  name: string;
  from: number;
  /** Null means it keeps going. */
  to: number | null;
  /** "period": the minimum covers the whole stretch. "month": it applies to every month. */
  basis: "period" | "month";
  digital: number;
  local: number;
  total: number;
  /** Percent of net revenue. The minimum is whichever is greater. */
  percent: number;
}

/** What a second, and each territory after that, adds to the minimum, as a percent of the first. */
export interface StepDown {
  second: number;
  more: number;
}

export function readRules(records: Rec<"rules">[]): Rule[] {
  return records
    .map<Rule>((r) => {
      const digital = centsOr0(r.digital);
      const local = centsOr0(r.local);
      return {
        id: r.id,
        name: r.name || "Minimum",
        from: Number(r.from) || 0,
        to: r.to === "" ? null : Number(r.to),
        basis: r.basis === "month" ? "month" : "period",
        digital,
        local,
        total: centsOr0(r.total) || digital + local,
        percent: Number(r.percent) || 0,
      };
    })
    .sort((a, b) => a.from - b.from);
}

export function readStepDown(options: Rec<"options">[]): StepDown {
  const get = (id: string) => {
    const n = Number(options.find((o) => o.id === id)?.value);
    return Number.isFinite(n) && n >= 0 ? n : 100;
  };
  return { second: get("territory.second"), more: get("territory.more") };
}

/** A one-territory amount, for this many territories. */
export function forTerritories(cents: number, territories: number, step: StepDown): number {
  const n = Math.max(1, territories);
  const share = 100 + (n >= 2 ? step.second : 0) + Math.max(0, n - 2) * step.more;
  return Math.round((cents * share) / 100);
}

/** The calendar month counted as month 1. A location that opens after the 15th counts from the next month. */
function firstMonth(launch: string): string {
  const month = launch.slice(0, 7);
  return Number(launch.slice(8, 10)) > 15 ? nextMonth(month) : month;
}

/** Months from launch to a calendar month: the first month is 1, the month before is 0. */
export function monthNumber(launch: string, month: string): number {
  const [ly, lm] = firstMonth(launch).split("-").map(Number);
  const [y, m] = month.split("-").map(Number);
  return (y - ly) * 12 + (m - lm) + 1;
}

/** The calendar month that is this many months from launch. */
export function monthAt(launch: string, n: number): string {
  const [y, m] = firstMonth(launch).split("-").map(Number);
  const i = y * 12 + (m - 1) + (n - 1);
  return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;
}

export interface FundItem {
  id: string;
  name: string;
  chosen: boolean;
  /** HQ can say an item doesn't count toward the minimum. */
  counts: boolean;
  /** What it costs over its whole run. */
  total: number;
  /** What's paid in each calendar month. */
  byMonth: Record<string, number>;
  /** No date typed in, so it's counted from launch. */
  undated: boolean;
  /** Chosen, with the day its agreement was signed. */
  signed: boolean;
}

/** Spreads an item over the months it's paid in. Items with no date are counted from the launch month. */
export function readItem(r: Rec<"fund">, launch: string): FundItem {
  const cost = centsOr0(r.cost);
  const months = r.billing === "Every month" ? Math.min(60, Math.max(1, Number(r.months) || 1)) : 1;
  const start = r.start ? r.start.slice(0, 7) : launch.slice(0, 7);
  const byMonth: Record<string, number> = {};
  if (start) {
    let month = start;
    for (let i = 0; i < months; i++, month = nextMonth(month)) byMonth[month] = cost;
  }
  return { id: r.id, name: r.name, chosen: r.chosen === "yes", counts: r.counts !== "no", total: cost * months, byMonth, undated: !r.start, signed: r.chosen === "yes" && Boolean(r.signedOn) };
}

/** Where an option stands, in the words the pages use. */
export const optionStatus = (r: Pick<Rec<"fund">, "chosen" | "signedOn">) => (r.chosen !== "yes" ? "Looking at it" : r.signedOn ? "Agreement signed" : "Committed");

/** What a month's spending is split into. The first three are paid media and the rest is local marketing. */
export const PAID_PARTS = ["meta", "google", "simplifi"] as const;
export const LOCAL_PARTS = ["agencyFees", "localOther"] as const;
export const SPEND_PARTS = [...PAID_PARTS, ...LOCAL_PARTS] as const;
export type SpendPart = (typeof SPEND_PARTS)[number];
export const PART_LABELS: Record<SpendPart, string> = { meta: "Meta", google: "Google", simplifi: "Simpli.fi", agencyFees: "Agency fees", localOther: "Other local" };

type SpendCells = Partial<Pick<Rec<"spend">, SpendPart | "paidActual" | "localActual">>;

/** One side's total as it's stored: the parts added up, or the single amount entered before the hub split them. "" means not entered. */
function sideTotal(s: SpendCells | undefined, parts: readonly SpendPart[], single: "paidActual" | "localActual"): string {
  const given = parts.map((p) => s?.[p]).filter(Boolean);
  return given.length ? storeCents(given.reduce((n, v) => n + centsOr0(v), 0)) : (s?.[single] ?? "");
}

/** The two totals to save with a month's parts. An older single amount stays until someone fills in its split. */
export function spendTotals(parts: Record<SpendPart, string>, old?: SpendCells): { paidActual: string; localActual: string } {
  const side = (keys: readonly SpendPart[], single: "paidActual" | "localActual") => {
    const wasSplit = keys.some((k) => old?.[k]);
    return sideTotal({ ...parts, [single]: wasSplit ? "" : old?.[single] }, keys, single);
  };
  return { paidActual: side(PAID_PARTS, "paidActual"), localActual: side(LOCAL_PARTS, "localActual") };
}

const sumFor = (items: FundItem[], month: string) => items.reduce((n, i) => n + (i.byMonth[month] ?? 0), 0);

export interface MonthPlan {
  month: string;
  number: number;
  paidPlanned: number;
  paidActual: number;
  localPlanned: number;
  localActual: number;
  revenue: number;
  /** What was typed in for each part, in cents. A part nobody filled in is null. */
  parts: Record<SpendPart, number | null>;
  /** Someone has typed in what was really spent. */
  entered: boolean;
  /** The month is over or under way, so actual spending matters more than the plan. */
  started: boolean;
}

export interface PeriodCheck {
  rule: Rule;
  months: MonthPlan[];
  /** Minimums for this location's territories. For a "month" rule these are for one month. */
  minimum: { digital: number; local: number; total: number };
  planned: { digital: number; local: number; total: number };
  actual: { digital: number; local: number; total: number };
}

const total = (months: MonthPlan[], key: "paidPlanned" | "paidActual" | "localPlanned" | "localActual") => months.reduce((n, m) => n + m[key], 0);

/** One month's plan and spending. */
function readMonth(month: string, number: number, counted: FundItem[], spend: Rec<"spend">[], thisMonth: string): MonthPlan {
  const s = spend.find((x) => x.month === month);
  const [paid, local] = [sideTotal(s, PAID_PARTS, "paidActual"), sideTotal(s, LOCAL_PARTS, "localActual")];
  return {
    month,
    number,
    paidPlanned: centsOr0(s?.paidPlanned),
    paidActual: centsOr0(paid),
    localPlanned: sumFor(counted, month),
    localActual: centsOr0(local),
    revenue: centsOr0(s?.revenue),
    parts: Object.fromEntries(SPEND_PARTS.map((p) => [p, s?.[p] ? centsOr0(s[p]) : null])) as Record<SpendPart, number | null>,
    entered: Boolean(paid || local),
    started: month <= thisMonth,
  };
}

const counting = (items: FundItem[]) => items.filter((i) => i.chosen && i.counts);

/** Lines up a location's plan and spending with each minimum, through the month numbered `through`. */
export function checkPlan(input: {
  launch: string;
  territories: number;
  rules: Rule[];
  step: StepDown;
  items: FundItem[];
  spend: Rec<"spend">[];
  thisMonth: string;
  through?: number;
}): PeriodCheck[] {
  const { launch, territories, rules, step, spend, thisMonth, through = 12 } = input;
  if (!launch) return [];
  const counted = counting(input.items);
  return rules
    .filter((r) => r.from <= through)
    .map((rule) => {
      const last = Math.min(rule.to ?? through, through);
      const months: MonthPlan[] = [];
      for (let n = rule.from; n <= last; n++) months.push(readMonth(monthAt(launch, n), n, counted, spend, thisMonth));
      const scale = (cents: number) => forTerritories(cents, territories, step);
      const pair = (digital: number, local: number) => ({ digital, local, total: digital + local });
      return {
        rule,
        months,
        minimum: { digital: scale(rule.digital), local: scale(rule.local), total: scale(rule.total) },
        planned: pair(total(months, "paidPlanned"), total(months, "localPlanned")),
        actual: pair(total(months, "paidActual"), total(months, "localActual")),
      };
    });
}

/** One month's minimum: the set amount, or the percent of net revenue if that's more. */
export function monthMinimum(check: PeriodCheck, month: MonthPlan): number {
  return Math.max(check.minimum.total, Math.round((month.revenue * check.rule.percent) / 100));
}

/** Where a whole stretch is short of its minimum: paid media, local marketing or the two together. */
export function shortfalls(check: PeriodCheck, thisMonth: string): { what: "Paid media" | "Local marketing" | "The total"; cents: number }[] {
  const likely = (part: "paid" | "local") =>
    check.months.reduce((n, m) => {
      const [planned, actual] = part === "paid" ? [m.paidPlanned, m.paidActual] : [m.localPlanned, m.localActual];
      return n + (m.month < thisMonth && m.entered ? actual : m.month < thisMonth ? planned : Math.max(planned, actual));
    }, 0);
  const [paid, local] = [likely("paid"), likely("local")];
  return [
    { what: "Paid media" as const, cents: check.minimum.digital - paid },
    { what: "Local marketing" as const, cents: check.minimum.local - local },
    { what: "The total" as const, cents: check.minimum.total - paid - local },
  ].filter((s) => s.cents > 0);
}

/** What a month is likely to come to: what was really spent once it's over, the plan until then. */
export function expected(month: MonthPlan, thisMonth: string): number {
  const planned = month.paidPlanned + month.localPlanned;
  const actual = month.paidActual + month.localActual;
  if (month.month < thisMonth) return month.entered ? actual : planned;
  return Math.max(planned, actual);
}

export interface MoneyPlan {
  launch: string;
  territories: number;
  rules: Rule[];
  step: StepDown;
  /** This location's saved options, as typed. */
  options: Rec<"fund">[];
  items: FundItem[];
  spend: Rec<"spend">[];
  through: number;
  checks: PeriodCheck[];
  /** A month outside every minimum. */
  loose: (month: string) => MonthPlan;
}

/** Everything the money pages need about one location. */
export function moneyPlan(records: Pick<Records, "rules" | "options" | "fund" | "spend">, place: Pick<HubLocation, "name" | "launchDate" | "territories">, thisMonth: string): MoneyPlan {
  const launch = place.launchDate;
  const rules = readRules(records.rules);
  const step = readStepDown(records.options);
  const options = records.fund.filter((r) => sameName(r.location, place.name));
  const items = options.map((r) => readItem(r, launch));
  const spend = records.spend.filter((r) => sameName(r.location, place.name));
  const through = throughMonth(launch, thisMonth);
  const checks = checkPlan({ launch, territories: place.territories, rules, step, items, spend, thisMonth, through });
  const loose = (month: string) => readMonth(month, launch ? monthNumber(launch, month) : 0, counting(items), spend, thisMonth);
  return { launch, territories: place.territories, rules, step, options, items, spend, through, checks, loose };
}

/** Always whole years from launch, so the current month is on the page. */
export function throughMonth(launch: string, thisMonth: string): number {
  return launch ? Math.max(12, Math.ceil(monthNumber(launch, thisMonth) / 12) * 12) : 12;
}

/** What's chosen, and how much of it falls outside every stretch with a minimum. */
export function chosenTotals(items: FundItem[], checks: PeriodCheck[]) {
  const chosen = items.filter((i) => i.chosen);
  const covered = new Set(checks.flatMap((c) => c.months.map((m) => m.month)));
  const sum = (list: FundItem[]) => list.reduce((n, i) => n + i.total, 0);
  const counted = chosen.filter((i) => i.counts);
  const outside = counted.reduce((n, i) => n + Object.entries(i.byMonth).reduce((m, [month, cents]) => m + (covered.has(month) ? 0 : cents), 0), 0);
  return { count: chosen.length, total: sum(chosen), notCounted: sum(chosen.filter((i) => !i.counts)), outside };
}

/** The stretch a location is in, or the next one to come. */
export function currentCheck(checks: PeriodCheck[], thisMonth: string): PeriodCheck | null {
  return checks.find((c) => c.months.length > 0 && c.months[c.months.length - 1].month >= thisMonth) ?? checks[checks.length - 1] ?? null;
}

export interface PastedRules {
  rules: { name: string; from: string; to: string; basis: string; digital: string; local: string; total: string; percent: string }[];
  second: string | null;
  more: string | null;
}

const COLUMNS = "Name | From month | To month | period or month | Digital | Local | Total | Percent of net revenue";

/**
 * Reads minimums pasted as lines, so HQ can enter them all at once:
 *   Launch window | 0 | 3 | period | 14000 | 10800 | 24800 |
 *   Second territory | 40
 *   Each territory after | 20
 * Throws one plain sentence when a line can't be read.
 */
export function parseRules(raw: string): PastedRules {
  const out: PastedRules = { rules: [], second: null, more: null };
  for (const row of raw.split(/\r?\n/).map((l) => l.trim())) {
    if (!row || /^name\s*[|\t]/i.test(row)) continue;
    const cells = row.split(/[|\t]/).map((c) => c.trim());
    const oops = (why: string): never => {
      throw new Error(`"${row.slice(0, 60)}" ${why}`);
    };
    const percent = (cell = "") => {
      const n = cell.replace(/%/g, "").trim();
      if (n && (!/^\d{1,3}(\.\d+)?$/.test(n) || Number(n) > 100)) oops("has a percent that isn't between 0 and 100.");
      return n;
    };
    if (/^second territory$/i.test(cells[0])) {
      out.second = percent(cells[1]) || oops("needs a percent.");
      continue;
    }
    if (/^each territory after$/i.test(cells[0])) {
      out.more = percent(cells[1]) || oops("needs a percent.");
      continue;
    }
    if (cells.length < 7) oops(`doesn't have enough parts. Each line should be: ${COLUMNS}.`);
    const [name, from, to, basis, digital, local, sum, share] = cells;
    if (!/^\d{1,3}$/.test(from) || (to && !/^\d{1,3}$/.test(to)) || (to && Number(to) < Number(from))) oops("has months that don't make sense.");
    if (!/^(period|month)$/i.test(basis)) oops('needs "period" or "month" as its fourth part.');
    const amount = (cell: string) => {
      if (!cell) return "";
      const cents = parseCents(cell);
      return cents === null ? oops("has an amount that can't be read.") : storeCents(cents);
    };
    const rule = { name, from, to, basis: basis.toLowerCase(), digital: amount(digital), local: amount(local), total: amount(sum), percent: percent(share) };
    if (!rule.digital && !rule.local && !rule.total && !rule.percent) oops("has no minimum in it.");
    out.rules.push(rule);
  }
  if (!out.rules.length) throw new Error(`There's nothing to add. Each line should be: ${COLUMNS}.`);
  return out;
}
