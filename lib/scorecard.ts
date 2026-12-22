import { parseDate } from "./dates";
import { centsOr0, parseCents, storeCents } from "./money";
import type { Rec } from "./tables";

// Weekly results: leads, appointments, sales and what an appointment cost. Weeks start on Monday.

export interface Week {
  id: string;
  ref: string;
  week: string;
  leads: number;
  appointments: number;
  sales: number;
  revenue: number;
  spend: number;
}

export interface Goals {
  leads: number;
  appointments: number;
  sales: number;
  /** In cents. */
  costPerAppointment: number;
}

const count = (raw: string | undefined) => {
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
};

export function readWeek(r: Rec<"weeks">): Week {
  return { id: r.id, ref: r.ref, week: r.week, leads: count(r.leads), appointments: count(r.appointments), sales: count(r.sales), revenue: centsOr0(r.revenue), spend: centsOr0(r.spend) };
}

export function readGoals(r: Rec<"goals"> | undefined): Goals {
  return { leads: count(r?.leads), appointments: count(r?.appointments), sales: count(r?.sales), costPerAppointment: centsOr0(r?.costPerAppointment) };
}

/** The Monday of the week a date falls in. */
export function mondayOf(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Adds weeks together. */
export function sumWeeks(weeks: Week[]): Omit<Week, "id" | "ref" | "week"> {
  const add = (key: "leads" | "appointments" | "sales" | "revenue" | "spend") => weeks.reduce((n, w) => n + w[key], 0);
  return { leads: add("leads"), appointments: add("appointments"), sales: add("sales"), revenue: add("revenue"), spend: add("spend") };
}

/** Null when there were no appointments, since there's nothing to divide by. */
export function costPerAppointment(w: { spend: number; appointments: number }): number | null {
  return w.appointments > 0 && w.spend > 0 ? Math.round(w.spend / w.appointments) : null;
}

export type WeekFields = { week: string; leads: string; appointments: string; sales: string; revenue: string; spend: string };

/**
 * Reads weeks copied from a spreadsheet: week, leads, appointments, sales, sales amount, spend.
 * Throws one plain sentence when a line can't be read.
 */
export function parseWeeks(raw: string): WeekFields[] {
  const weeks: WeekFields[] = [];
  for (const row of raw.split(/\r?\n/).map((l) => l.trim())) {
    if (!row || /^(week|date)/i.test(row)) continue;
    // Amounts like "1,200" have commas in them, so commas only split a line that has no tabs or bars.
    const cells = row.split(/[\t|]/.test(row) ? /[\t|]/ : /,(?!\d{3}\b)/).map((c) => c.trim());
    const oops = (why: string): never => {
      throw new Error(`"${row.slice(0, 60)}" ${why}`);
    };
    const day = parseDate(cells[0]) || oops("doesn't start with a date.");
    const whole = (cell = "", what: string) => {
      const n = cell.replace(/,/g, "");
      if (n && !/^\d{1,6}$/.test(n)) oops(`has ${what} that isn't a whole number.`);
      return n;
    };
    const amount = (cell = "", what: string) => {
      if (!cell) return "";
      const cents = parseCents(cell);
      return cents === null ? oops(`has a ${what} that isn't an amount.`) : storeCents(cents);
    };
    weeks.push({
      week: mondayOf(day),
      leads: whole(cells[1], "a number of leads"),
      appointments: whole(cells[2], "a number of appointments"),
      sales: whole(cells[3], "a number of sales"),
      revenue: amount(cells[4], "sales amount"),
      spend: amount(cells[5], "spend"),
    });
  }
  if (!weeks.length) throw new Error("There's nothing to add. Paste one week on each line, starting with the date.");
  const seen = new Set<string>();
  for (const w of weeks) {
    if (seen.has(w.week)) throw new Error(`The week of ${w.week} is in there twice.`);
    seen.add(w.week);
  }
  return weeks;
}
