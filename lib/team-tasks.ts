import { daysBetween, parseDate, today } from "./dates";

// The launch task list as HQ sees it on the Team tasks page: who has what, what's late, and what
// nobody has. The tasks themselves live in the task tool; the hub only shows a copy of the list,
// loaded as a CSV file (lib/team-tasks-file.ts), so nothing here can be assigned or closed.

export interface TeamTask {
  title: string;
  /** The launch it belongs to, or "" for work that isn't about one. */
  launch: string;
  /** Everyone named on it. Empty when it's only assigned to a team, or to nobody. */
  people: string[];
  /** Who HQ thinks should take it. Only a suggestion until the task tool has a name on it. */
  suggested: string[];
  /** The team or role it's assigned to, like "HQ Marketing". */
  team: string;
  workstream: string;
  status: string;
  /** "YYYY-MM-DD", or "". */
  due: string;
  /** Where the date comes from, when it isn't a date someone set on the task. */
  dateNote: string;
  /** Weeks from the grand opening, or null. Negative is before. */
  week: number | null;
  link: string;
  /** When HQ plans to do it, in its own words, like "Now". Only for narrowing the list. */
  when: string;
  /** A short remark, like why it needs checking. */
  note: string;
}

export interface TaskList {
  tasks: TeamTask[];
  /** The day the list was taken from the task tool, or "". */
  asOf: string;
}

/** How far ahead "Coming up" looks. */
export const SOON_DAYS = 30;
/** After this many days the page says the list is old. */
export const OLD_DAYS = 7;

export const COLUMNS = ["Task", "Launch", "Person", "Team", "Workstream", "Status", "Due", "Date note", "Week", "Link", "Suggested", "When", "Note", "As of"] as const;
const REQUIRED = ["Task", "Person", "Status", "Due"] as const;

/** Finished, dropped, or a marker on the timeline and not something to do. */
const NOT_WORK = /^(done|complete|completed|n\/a|canceled|cancelled|milestone)$/i;

/** Reads CSV text, with quoted cells that can hold commas, quotes and line breaks. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (src[i + 1] === '"') cell += src[++i];
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === "," || c === "\n") {
      row.push(cell);
      cell = "";
      if (c === "\n") {
        rows.push(row);
        row = [];
      }
    } else cell += c;
  }
  if (quoted) throw new Error("The file stops in the middle of a quoted cell, so part of it may be missing. Export it again.");
  if (cell || row.length) rows.push([...row, cell]);
  return rows.filter((r) => r.some((c) => c.trim()));
}

/** The open tasks in a list. Throws one plain sentence when the file isn't a task list. */
export function parseTasks(csv: string): TaskList {
  const [head = [], ...rows] = parseCsv(csv);
  const headers = head.map((h) => h.trim().toLowerCase());
  const missing = REQUIRED.filter((c) => !headers.includes(c.toLowerCase()));
  if (missing.length) throw new Error(`That file has no ${missing.join(", ")} column. The first row should name the columns.`);
  const at = Object.fromEntries(COLUMNS.map((c) => [c, headers.indexOf(c.toLowerCase())])) as Record<(typeof COLUMNS)[number], number>;
  let asOf = "";
  const names = (cell: string) => [...new Set(cell.split(/[,;]/).map((p) => p.trim()).filter(Boolean))];
  const tasks: TeamTask[] = [];
  rows.forEach((row, i) => {
    const cell = (c: (typeof COLUMNS)[number]) => (row[at[c]] ?? "").replace(/\s+/g, " ").trim();
    asOf ||= parseDate(cell("As of"));
    const title = cell("Task");
    if (!title || NOT_WORK.test(cell("Status"))) return;
    const due = parseDate(cell("Due"));
    if (cell("Due") && !due) throw new Error(`Row ${i + 2} has a due date the hub can't read: ${cell("Due").slice(0, 40)}.`);
    const week = cell("Week");
    const link = cell("Link");
    tasks.push({
      title,
      launch: cell("Launch"),
      people: names(cell("Person")),
      suggested: names(cell("Suggested")),
      team: cell("Team"),
      workstream: cell("Workstream"),
      status: cell("Status"),
      due,
      dateNote: cell("Date note"),
      week: /^[+-]?\d+$/.test(week) ? Number(week) : null,
      link: /^https:\/\//i.test(link) ? link : "",
      when: cell("When"),
      note: cell("Note"),
    });
  });
  return { tasks, asOf };
}

export const isMarketing = (t: TeamTask) => /marketing/i.test(t.workstream) || /marketing/i.test(t.team);
export const isLate = (t: TeamTask, now = today()) => Boolean(t.due) && t.due < now;
export const isSoon = (t: TeamTask, now = today()) => Boolean(t.due) && t.due >= now && daysBetween(now, t.due) <= SOON_DAYS;
export const sameWho = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Dated first, soonest first. Then by week from the opening, then the rest. */
export const bySoonest = (a: TeamTask, b: TeamTask) =>
  (a.due || "9").localeCompare(b.due || "9") || (a.week ?? 999) - (b.week ?? 999) || a.title.localeCompare(b.title) || a.launch.localeCompare(b.launch);

export function weekLabel(week: number | null): string {
  if (week === null) return "No date";
  if (week === 0) return "Opening week";
  const n = Math.abs(week);
  return `${n} ${n === 1 ? "week" : "weeks"} ${week < 0 ? "before" : "after"} opening`;
}

export interface TaskGroup {
  title: string;
  team: string;
  suggested: string[];
  tasks: TeamTask[];
}

/**
 * The same task repeats on every launch, so tasks nobody has are listed once each, with the
 * launches under them. The one that's needed soonest comes first.
 */
export function groupByTask(tasks: TeamTask[]): TaskGroup[] {
  const groups = new Map<string, TaskGroup>();
  for (const t of [...tasks].sort(bySoonest)) {
    const key = `${t.title}\n${t.team}\n${t.suggested}`.toLowerCase();
    const group = groups.get(key);
    if (group) group.tasks.push(t);
    else groups.set(key, { title: t.title, team: t.team, suggested: t.suggested, tasks: [t] });
  }
  return [...groups.values()];
}
