import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { daysBetween, formatPlanDate, today } from "@/lib/dates";
import { findLocation } from "@/lib/locations";
import { can } from "@/lib/permissions";
import { getRecords } from "@/lib/records";
import { formatMoment, isClosed, replyBy } from "@/lib/request-kinds";
import { requirePermission } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { bySoonest, COLUMNS, groupByTask, isLate, isMarketing, isSoon, OLD_DAYS, sameWho, SOON_DAYS, weekLabel, type TaskGroup, type TeamTask } from "@/lib/team-tasks";
import { readTeamTasks, teamTasksEnabled } from "@/lib/team-tasks-file";
import { loadTasksAction } from "./actions";

export const metadata: Metadata = { title: "Team tasks" };

type Props = { searchParams: Promise<{ show?: string; launch?: string; scope?: string; when?: string; notice?: string; error?: string }> };

const SHOWS = ["people", "nobody", "late", "soon", "all"] as const;
type Show = (typeof SHOWS)[number];
/** Long lists stop here. Picking a launch shortens them. */
const MOST = 200;

/** Something on a person's list: a launch task, or work that's already in the hub. */
interface Item {
  key: string;
  title: string;
  where: string;
  due: string;
  dueText: string;
  late: boolean;
  status: string;
  href: string;
  outside: boolean;
  note: string;
}

function When({ task, now }: { task: TeamTask; now: string }) {
  if (!task.due) return <span className="muted small">{weekLabel(task.week)}</span>;
  return (
    <>
      <span className={isLate(task, now) ? "warn" : undefined}>{formatPlanDate(task.due, "short")}</span>
      {task.dateNote && <span className="muted small task-note">{task.dateNote}</span>}
    </>
  );
}

const TaskLink = ({ task, children }: { task: TeamTask; children: React.ReactNode }) =>
  task.link ? (
    <a href={task.link} target="_blank" rel="noreferrer">
      {children}
    </a>
  ) : (
    <>{children}</>
  );

function TaskTable({ tasks, now, caption }: { tasks: TeamTask[]; now: string; caption: string }) {
  return (
    <>
      <div className="table-wrap">
        <table className="data-table">
          <caption className="visually-hidden">{caption}</caption>
          <thead>
            <tr>
              <th scope="col">Task</th>
              <th scope="col">Launch</th>
              <th scope="col">Who</th>
              <th scope="col">Due</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {tasks.slice(0, MOST).map((t, i) => (
              <tr key={i}>
                <th scope="row">
                  <TaskLink task={t}>{t.title}</TaskLink>
                  {t.note && <span className="muted small task-note">{t.note}</span>}
                </th>
                <td>{t.launch || "Not for one launch"}</td>
                <td>{t.people.length ? t.people.join(", ") : <span className="warn">Nobody{t.team ? ` (${t.team})` : ""}</span>}
                  {!t.people.length && t.suggested.length > 0 && <span className="muted small task-note">Suggested: {t.suggested.join(", ")}</span>}
                </td>
                <td>
                  <When task={t} now={now} />
                </td>
                <td>{t.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {tasks.length > MOST && (
        <p className="muted small table-foot">
          Showing the first {MOST} of {tasks.length}. Pick a launch to see fewer.
        </p>
      )}
    </>
  );
}

/** Tasks nobody has yet, each listed once with its launches under it. */
function TaskGroups({ groups, now, showWho }: { groups: TaskGroup[]; now: string; showWho?: boolean }) {
  return (
    <ul className="record-list">
      {groups.map((g) => {
        const first = g.tasks[0];
        const behind = g.tasks.filter((t) => isLate(t, now)).length;
        const sameNote = g.tasks.every((t) => t.note === first.note);
        return (
          <li key={`${g.title}/${g.team}/${g.suggested}`}>
            <div className="record">
              <span className="person">
                <strong>{g.title}</strong>
                {showWho && <span className="muted small">{g.team ? `Assigned to ${g.team}, no person` : "No team or person"}</span>}
                {showWho && g.suggested.length > 0 && <span className="muted small">Suggested: {g.suggested.join(", ")}</span>}
                {sameNote && first.note && <span className="muted small">{first.note}</span>}
              </span>
              <span className="record-meta">
                {g.tasks.length === 1 ? first.launch || "Not for one launch" : `${g.tasks.length} launches`}
                <span className={isLate(first, now) ? "warn small task-note" : "muted small task-note"}>
                  {behind && g.tasks.length > 1 ? `${behind} overdue, first was due ` : behind ? "Was due " : first.due && g.tasks.length > 1 ? "First due " : first.due ? "Due " : ""}
                  {first.due ? formatPlanDate(first.due, "short") : weekLabel(first.week)}
                </span>
              </span>
            </div>
            <details className="edit-row">
              <summary>
                Open {g.tasks.length === 1 ? "it" : "them"}
                <span className="visually-hidden">: {g.title}</span>
              </summary>
              <ul className="record-list compact">
                {g.tasks.map((t, i) => (
                  <li key={i}>
                    <div className="record">
                      <span className="person">
                        <TaskLink task={t}>{t.launch || t.title}</TaskLink>
                        {!sameNote && t.note && <span className="muted small">{t.note}</span>}
                      </span>
                      <span className="record-meta">
                        <span className="pill">{t.status}</span> <When task={t} now={now} />
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

export default async function TeamTasksPage({ searchParams }: Props) {
  const viewer = await requirePermission("review");
  const [params, settings, records, loaded] = await Promise.all([
    searchParams,
    getSettings(),
    getRecords(),
    readTeamTasks().catch((error) => {
      console.error("Task list unavailable:", error);
      return "failed" as const;
    }),
  ]);
  const now = today();
  const list = loaded === "failed" ? null : loaded;
  const show: Show = SHOWS.find((s) => s === params.show) ?? "people";
  const everything = params.scope === "all";
  const inScope = (list?.tasks ?? []).filter((t) => everything || isMarketing(t));
  const launches = [...new Set((list?.tasks ?? []).map((t) => t.launch).filter(Boolean))].sort();
  const launch = launches.find((l) => l === params.launch) ?? "";
  // In the order the soonest task of each comes up, so "Now" is ahead of "Later".
  const whens = [...new Set([...(list?.tasks ?? [])].sort(bySoonest).map((t) => t.when).filter(Boolean))];
  const when = whens.find((w) => w === params.when) ?? "";
  const tasks = inScope.filter((t) => (!launch || t.launch === launch) && (!when || t.when === when)).sort(bySoonest);

  const nobody = tasks.filter((t) => !t.people.length);
  const late = tasks.filter((t) => isLate(t, now));
  const soon = tasks.filter((t) => isSoon(t, now));
  const undated = tasks.filter((t) => !t.due).length;
  const asOf = list ? list.asOf || today(new Date(list.loadedAt)) : "";
  const age = asOf ? daysBetween(asOf, now) : 0;

  const href = (change: Partial<Record<"show" | "launch" | "scope" | "when", string>>) => {
    const next = { show: show === "people" ? "" : show, launch, scope: everything ? "all" : "", when, ...change };
    const q = new URLSearchParams(Object.entries(next).filter(([, v]) => v)).toString();
    return `/admin/team${q ? `?${q}` : ""}`;
  };

  // The team is everyone at HQ who can answer requests, plus anyone else named on a task.
  const team = settings.users.filter((u) => can(u, "review")).map((u) => ({ name: u.name || u.email, email: u.email }));
  if (!team.some((p) => sameWho(p.email, viewer.email))) team.push({ name: viewer.name, email: viewer.email });
  for (const name of tasks.flatMap((t) => (t.people.length ? t.people : t.suggested))) if (!team.some((p) => sameWho(p.name, name) || sameWho(p.email, name))) team.push({ name, email: "" });

  const placeName = (name: string) => findLocation(settings, name)?.displayName ?? (name || "Location not known");
  const has = (who: string, p: { name: string; email: string }) => Boolean(who) && (sameWho(who, p.name) || sameWho(who, p.email));
  const people = team
    .map((p) => {
      const toItem = (t: TeamTask, i: number): Item => ({ key: `t${i}`, title: t.title, where: t.launch, due: t.due, dueText: t.due ? formatPlanDate(t.due, "short") : weekLabel(t.week), late: isLate(t, now), status: t.status, href: t.link, outside: true, note: t.note });
      const items = tasks.filter((t) => t.people.some((n) => has(n, p))).map(toItem);
      const suggested = groupByTask(tasks.filter((t) => !t.people.length && t.suggested.some((n) => has(n, p))));
      // Work kept in the hub isn't part of a launch, so it's left out while one launch is picked.
      if (!launch) {
        for (const r of records.requests.filter((x) => !isClosed(x.status) && has(x.owner, p))) {
          const due = [replyBy(r), r.neededBy].filter(Boolean).sort()[0] ?? "";
          items.push({ key: r.id, title: r.title, where: `Question or request, ${placeName(r.location)}`, due, dueText: due ? formatPlanDate(due, "short") : "No date", late: Boolean(due) && due < now, status: r.status === "Waiting on you" ? "Waiting on them" : r.status, href: `/requests#${r.id}`, outside: false, note: "" });
        }
        for (const v of records.videos.filter((x) => (x.stage === "Approved" || x.stage === "Editing") && has(x.owner, p)))
          items.push({ key: v.id, title: v.title, where: `Video, ${placeName(v.location)}`, due: v.due, dueText: v.due ? formatPlanDate(v.due, "short") : "No date", late: Boolean(v.due) && v.due < now, status: v.stage, href: "/editing", outside: false, note: "" });
      }
      return { ...p, suggested, items: items.sort((a, b) => (a.due || "9").localeCompare(b.due || "9")) };
    })
    .sort((a, b) => b.items.length + b.suggested.length - a.items.length - a.suggested.length || a.name.localeCompare(b.name));
  const idle = people.filter((p) => !p.items.length && !p.suggested.length);

  const tabs: [Show, string, number | null][] = [
    ["people", "By person", null],
    ["nobody", "Nobody named", nobody.length],
    ["late", "Overdue", late.length],
    ["soon", `Next ${SOON_DAYS} days`, soon.length],
    ["all", "All open", tasks.length],
  ];

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>Team tasks</h1>
        <p>Who has what across every launch, and what nobody has yet. This is a copy to look at. Assign and close tasks where they live, using the link on each one.</p>
      </div>
      <Notice notice={params.notice} error={params.error ?? (loaded === "failed" ? "The task list couldn't be read just now. Work kept in the hub still shows below." : undefined)} />

      {list && (
        <>
          <p className={age > OLD_DAYS ? "warn small" : "muted small"}>
            Task list from {formatPlanDate(asOf)}
            {age > OLD_DAYS ? `, ${age} days ago. Load a newer one before relying on it.` : `. Loaded ${formatMoment(list.loadedAt)}${list.loadedBy ? ` by ${list.loadedBy}` : ""}.`}
          </p>
          <ul className="stat-row team-stats">
            <li>
              <span className="stat-label">Nobody named</span>
              <strong>{nobody.length}</strong>
              <span className="stat-note">of {tasks.length} open tasks</span>
            </li>
            <li>
              <span className="stat-label">Overdue</span>
              <strong>{late.length}</strong>
              <span className="stat-note">{late.filter((t) => !t.people.length).length} with nobody named</span>
            </li>
            <li>
              <span className="stat-label">Due in the next {SOON_DAYS} days</span>
              <strong>{soon.length}</strong>
              <span className="stat-note">{soon.filter((t) => !t.people.length).length} with nobody named</span>
            </li>
            <li>
              <span className="stat-label">No due date</span>
              <strong>{undated}</strong>
              <span className="stat-note">Can&rsquo;t show as overdue or coming up</span>
            </li>
          </ul>
        </>
      )}

      <div className="toolbar">
        <nav className="filters" aria-label="Show">
          {tabs.map(([key, label, count]) => (
            <Link key={key} className="filter" href={href({ show: key === "people" ? "" : key })} aria-current={show === key ? "true" : undefined}>
              {label}
              {count === null ? "" : ` (${count})`}
            </Link>
          ))}
        </nav>
        {list && (
          <form action="/admin/team" className="location-picker">
            {show !== "people" && <input type="hidden" name="show" value={show} />}
            <label htmlFor="task-launch">Launch</label>
            <select id="task-launch" name="launch" defaultValue={launch} key={`l-${launch}`}>
              <option value="">Every launch</option>
              {launches.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
            <label htmlFor="task-scope">Tasks</label>
            <select id="task-scope" name="scope" defaultValue={everything ? "all" : ""} key={`s-${everything}`}>
              <option value="">Marketing</option>
              <option value="all">The whole opening process</option>
            </select>
            {whens.length > 0 && (
              <>
                <label htmlFor="task-when">When</label>
                <select id="task-when" name="when" defaultValue={when} key={`w-${when}`}>
                  <option value="">Any time</option>
                  {whens.map((w) => (
                    <option key={w}>{w}</option>
                  ))}
                </select>
              </>
            )}
            <button type="submit" className="button secondary">
              Show
            </button>
          </form>
        )}
      </div>

      {!list && loaded !== "failed" && <p className="muted">No task list has been loaded yet, so this only shows work kept in the hub.</p>}

      {show === "people" && (
        <>
          {people
            .filter((p) => p.items.length || p.suggested.length)
            .map((p) => (
              <section key={p.name} className="team-person" aria-label={p.name}>
                <h2>
                  {p.name}{" "}
                  <span className="count">
                    {p.items.length} open
                    {p.items.some((i) => i.late) ? `, ${p.items.filter((i) => i.late).length} overdue` : ""}
                    {p.suggested.length ? `, ${p.suggested.reduce((n, g) => n + g.tasks.length, 0)} suggested` : ""}
                  </span>
                </h2>
                <ul className="record-list compact">
                  {p.items.map((i) => (
                    <li key={i.key}>
                      <div className="record">
                        <span className="person">
                          {i.href ? (
                            <a href={i.href} {...(i.outside ? { target: "_blank", rel: "noreferrer" } : {})}>
                              {i.title}
                            </a>
                          ) : (
                            <span>{i.title}</span>
                          )}
                          {i.where && <span className="muted small">{i.where}</span>}
                          {i.note && <span className="muted small">{i.note}</span>}
                        </span>
                        <span className="record-meta">
                          <span className="pill">{i.status}</span> <span className={i.late ? "warn small" : "muted small"}>{i.late ? `Was due ${i.dueText}` : i.dueText}</span>
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
                {p.suggested.length > 0 && (
                  <>
                    <h3>Suggested, not assigned yet</h3>
                    <TaskGroups groups={p.suggested} now={now} />
                  </>
                )}
              </section>
            ))}
          {idle.length > 0 && (
            <p className="muted">
              Nothing with their name on it{launch ? ` for ${launch}` : ""}: {idle.map((p) => p.name).join(", ")}.
            </p>
          )}
          {nobody.length > 0 && (
            <p>
              <Link href={href({ show: "nobody" })}>See the {nobody.length} tasks nobody is named on</Link>
            </p>
          )}
        </>
      )}

      {show === "nobody" &&
        (nobody.length === 0 ? (
          <p className="muted">Every open task here has someone&rsquo;s name on it.</p>
        ) : (
          <>
            <p className="muted small">The same task repeats on each launch, so each one is listed once with its launches under it. The soonest is first.</p>
            <TaskGroups groups={groupByTask(nobody)} now={now} showWho />
          </>
        ))}

      {show === "late" && (late.length ? <TaskTable tasks={late} now={now} caption="Overdue tasks" /> : <p className="muted">Nothing with a due date is overdue.</p>)}
      {show === "soon" && (soon.length ? <TaskTable tasks={soon} now={now} caption={`Tasks due in the next ${SOON_DAYS} days`} /> : <p className="muted">Nothing with a due date falls in the next {SOON_DAYS} days.</p>)}
      {show === "all" && (tasks.length ? <TaskTable tasks={tasks} now={now} caption="All open tasks" /> : <p className="muted">No open tasks.</p>)}

      {can(viewer, "hq") && teamTasksEnabled() && (
        <details className="edit-panel team-load" key={list?.loadedAt ?? "none"}>
          <summary>Load a new task list</summary>
          <SaveForm action={loadTasksAction}>
            <div className="field">
              <label htmlFor="task-file">CSV file</label>
              <input id="task-file" name="file" type="file" accept=".csv,text/csv" required />
              <p className="hint">
                It replaces the whole list. The first row names the columns: {COLUMNS.join(", ")}. Task, Person, Status and Due have to be there, and a cell can be blank.
              </p>
            </div>
            <button type="submit" className="button">
              Load it
            </button>
          </SaveForm>
        </details>
      )}
    </div>
  );
}
