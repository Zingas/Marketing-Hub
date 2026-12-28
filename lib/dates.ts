// Date helpers shared by the server and the browser. Plan dates are "YYYY-MM-DD" strings.

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Reads a date typed into the settings sheet. Accepts "2027-03-01", "3/1/2027" and
 * "March 1, 2027" (or "Mar 1 2027"), since Sheets reformats what people type.
 */
export function parseDate(raw: string | undefined): string {
  const text = (raw ?? "").trim();
  if (!text) return "";
  let m = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) return valid(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[1], +m[2]);
  m = text.match(/^([A-Za-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/);
  if (m) {
    const i = MONTHS.findIndex((n) => n.startsWith(m![1].toLowerCase().slice(0, 3)));
    if (i >= 0) return valid(+m[3], i + 1, +m[2]);
  }
  return "";
}

function valid(y: number, mo: number, d: number): string {
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return "";
  return `${y}-${pad(mo)}-${pad(d)}`;
}

/** Today in Eastern time, where the marketing team works. */
export function today(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Whole days from `from` to `to` (both "YYYY-MM-DD"). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

/** The next Monday to Friday after a date. Holidays count as working days. */
export function nextWeekday(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  do d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}

/** "2027-03-01" → "March 1, 2027"; with short, "Mar 1". */
export function formatPlanDate(date: string, style: "long" | "short" = "long"): string {
  if (!date) return "";
  const d = new Date(`${date}T12:00:00Z`);
  return d.toLocaleDateString("en-US", style === "long" ? { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" } : { month: "short", day: "numeric", timeZone: "UTC" });
}
