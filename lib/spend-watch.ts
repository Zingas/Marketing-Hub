import { currentCheck, expected, moneyPlan, monthMinimum, shortfalls, type MoneyPlan, type PeriodCheck } from "./fund";
import { activeLocations } from "./locations";
import { formatCents } from "./money";
import { monthLabel, nextMonth, prevMonth } from "./months";
import type { Records } from "./tables";
import type { HubLocation, HubSettings } from "./types";

// Which locations need a call about their minimums, for HQ's spend tracker. Pure, and tested in
// tests/spend-watch.test.ts.

/** Worst first. */
export const LEVELS = ["short", "close", "missing", "setup", "early", "ok"] as const;
export type Level = (typeof LEVELS)[number];

export const LEVEL_LABELS: Record<Level, string> = {
  short: "Short",
  close: "Close, but under",
  missing: "Spend not entered",
  setup: "Not set up",
  early: "Not started",
  ok: "On track",
};

/** Under by this share of the minimum or less is close. More than that is short. */
const CLOSE = 0.1;
/** How many finished months to look back on. */
const LOOK_BACK = 3;

export interface Watch {
  place: HubLocation;
  plan: MoneyPlan;
  /** The stretch it's in, or the next one. */
  check: PeriodCheck | null;
  level: Level;
  /** Why it has that level, worst first. */
  reasons: { level: Level; text: string }[];
  /** Worth knowing, but not a problem by itself. */
  notes: string[];
  looked: number;
  committed: { count: number; cents: number };
  signed: { count: number; cents: number };
}

type MoneyRecords = Pick<Records, "rules" | "options" | "fund" | "spend">;

export function watchLocation(records: MoneyRecords, place: HubLocation, now: string): Watch {
  const plan = moneyPlan(records, place, now);
  const reasons: Watch["reasons"] = [];
  const notes: string[] = [];
  const under = (cents: number, minimum: number): Level => (cents <= minimum * CLOSE ? "close" : "short");
  let since = now;
  for (let i = 0; i < LOOK_BACK; i++) since = prevMonth(since);

  if (!plan.rules.length) reasons.push({ level: "setup", text: "The franchise minimums aren't entered." });
  if (!plan.launch) reasons.push({ level: "setup", text: "No launch date." });
  if (!plan.territories) notes.push("Territories aren't set, so this checks it as one.");

  let begun = false;
  const missing: string[] = [];
  for (const c of plan.checks) {
    if (!c.months.length) continue;
    const first = c.months[0].month;
    const last = c.months[c.months.length - 1].month;
    if (last < since) continue;
    const recent = c.months.filter((m) => m.month >= since && m.month < now);
    const blank = recent.filter((m) => !m.entered).map((m) => m.month);
    missing.push(...blank);

    if (c.rule.basis === "period") {
      const soon = first <= nextMonth(now);
      begun ||= soon;
      // Once the stretch is over, its verdict waits until every month is in.
      if (last < now && c.months.some((m) => !m.entered)) continue;
      const parts = shortfalls(c, now);
      const named = parts.filter((s) => s.what !== "The total");
      for (const s of named.length ? named : parts) {
        const minimum = s.what === "Paid media" ? c.minimum.digital : s.what === "Local marketing" ? c.minimum.local : c.minimum.total;
        const text = `${c.rule.name}: ${s.what === "The total" ? "the total" : s.what.toLowerCase()} is ${formatCents(s.cents)} under the ${formatCents(minimum)} minimum.`;
        if (soon) reasons.push({ level: under(s.cents, minimum), text });
        else notes.push(`${c.rule.name}, from ${monthLabel(first)}: ${formatCents(s.cents)} of ${s.what === "The total" ? "the total" : s.what.toLowerCase()} still to plan.`);
      }
      continue;
    }

    begun ||= first <= now;
    for (const m of recent) {
      const short = monthMinimum(c, m) - expected(m, now);
      if (m.entered && short > 0) reasons.push({ level: under(short, monthMinimum(c, m)), text: `${monthLabel(m.month)} was ${formatCents(short)} under the ${formatCents(monthMinimum(c, m))} minimum.` });
    }
    const current = c.months.find((m) => m.month === now);
    if (current) {
      const minimum = monthMinimum(c, current);
      const short = minimum - expected(current, now);
      if (short > 0) reasons.push({ level: under(short, minimum), text: `${monthLabel(now)} is heading for ${formatCents(short)} under the ${formatCents(minimum)} minimum.` });
    }
    const noRevenue = c.rule.percent > 0 ? recent.filter((m) => m.entered && !m.revenue).map((m) => monthLabel(m.month)) : [];
    if (noRevenue.length) notes.push(`Net revenue isn't entered for ${noRevenue.join(", ")}, so only the dollar minimum was checked, not ${c.rule.percent}% of revenue.`);
  }
  if (missing.length) reasons.push({ level: "missing", text: `Nothing entered for ${missing.map(monthLabel).join(", ")}.` });
  if (!reasons.length && !begun) reasons.push({ level: "early", text: "Its first minimum hasn't begun." });

  const tally = (items: MoneyPlan["items"]) => ({ count: items.length, cents: items.reduce((n, i) => n + i.total, 0) });
  const committed = tally(plan.items.filter((i) => i.chosen));
  const signed = tally(plan.items.filter((i) => i.signed));
  if (!plan.items.length) notes.push("No local options listed yet.");
  const unsigned = committed.count - signed.count;
  if (unsigned) notes.push(`No signed agreement on file for ${unsigned} of ${committed.count} commitments.`);

  reasons.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level));
  return { place, plan, check: currentCheck(plan.checks, now), level: reasons[0]?.level ?? "ok", reasons, notes, looked: plan.items.length, committed, signed };
}

/** Every active location, the ones that need the most attention first. */
export function watchAll(settings: HubSettings, records: MoneyRecords, now: string): Watch[] {
  return activeLocations(settings)
    .map((l) => watchLocation(records, l, now))
    .sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.place.displayName.localeCompare(b.place.displayName));
}

export interface LocalPiece {
  place: HubLocation;
  option: Records["fund"][number];
  cents: number;
  /** The months it's paid in. */
  first: string;
  last: string;
}

/** What locations have chosen that's running now or still to come, soonest first. These are the non-digital pieces to plan around. */
export function localPieces(watches: Watch[], now: string): LocalPiece[] {
  return watches
    .flatMap(({ place, plan }) =>
      plan.items.flatMap((item, i) => {
        const months = Object.keys(item.byMonth).sort();
        return item.chosen ? [{ place, option: plan.options[i], cents: item.total, first: months[0] ?? "", last: months[months.length - 1] ?? "" }] : [];
      }),
    )
    .filter((p) => !p.last || p.last >= now)
    .sort((a, b) => (a.option.start || a.first || "9").localeCompare(b.option.start || b.first || "9") || a.place.displayName.localeCompare(b.place.displayName));
}

/** Each location's launch window, added up: planned, signed and spent. */
export function launchTallies(watches: Watch[]) {
  return watches.flatMap(({ place, plan }) => {
    const check = plan.checks.find((c) => c.rule.basis === "period" && c.months.length);
    if (!check) return [];
    const inWindow = new Set(check.months.map((m) => m.month));
    const signed = plan.items.filter((i) => i.signed && i.counts).reduce((n, i) => n + Object.entries(i.byMonth).reduce((s, [m, c]) => s + (inWindow.has(m) ? c : 0), 0), 0);
    return [{ place, check, signed }];
  });
}

export const isAlert = (level: Level) => level === "short" || level === "close" || level === "missing";

/** The number beside the tracker in HQ's menu. */
export function needAttention(settings: HubSettings, records: MoneyRecords, now: string): number {
  return watchAll(settings, records, now).filter((w) => isAlert(w.level)).length;
}
