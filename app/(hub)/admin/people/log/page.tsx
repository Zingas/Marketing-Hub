import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/Notice";
import { today } from "@/lib/dates";
import { findLocation, locationHref } from "@/lib/locations";
import { requireAdmin } from "@/lib/session";
import { getSettingsForAdmin } from "@/lib/settings";
import { listVisits, visitsKept, type Visit } from "@/lib/visits";

export const metadata: Metadata = { title: "Sign-in log" };

type Props = { searchParams: Promise<{ q?: string; days?: string }> };

const PERIODS = [
  ["7", "7 days"],
  ["30", "30 days"],
  ["90", "90 days"],
  ["all", "Everything"],
] as const;

/** The most rows on one page. Older ones are found by searching for someone. */
const MOST = 500;

const time = (at: Date) => at.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });

function dayName(day: string, now: string) {
  const style: Intl.DateTimeFormatOptions = { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" };
  if (day.slice(0, 4) !== now.slice(0, 4)) style.year = "numeric";
  const name = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", style);
  return day === now ? `Today, ${name}` : name;
}

/** Who has been in the hub, day by day. */
export default async function SignInLogPage({ searchParams }: Props) {
  await requireAdmin();
  const [params, settings] = await Promise.all([searchParams, getSettingsForAdmin()]);
  const period = PERIODS.find(([key]) => key === params.days)?.[0] ?? "30";
  const q = (params.q ?? "").trim();
  const now = today();
  const since = period === "all" ? "" : today(new Date(Date.now() - (Number(period) - 1) * 86_400_000));

  let visits: Visit[] = [];
  let problem: string | undefined;
  try {
    if (visitsKept()) visits = await listVisits(since);
  } catch (error) {
    console.error("Couldn't read the sign-in log:", error);
    problem = "The log isn't responding right now. Reload in a minute.";
  }

  const found = visits
    .map((v) => {
      const user = settings.users.find((u) => u.email === v.email);
      return { ...v, name: user?.name || v.email, place: user?.location ? findLocation(settings, user.location) : null };
    })
    .filter((v) => !q || `${v.name} ${v.email} ${v.place?.name ?? ""} ${v.place?.displayName ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const shown = found.slice(0, MOST);
  const days = [...new Set(shown.map((v) => v.day))];
  const href = (days: string) => `/admin/people/log?${new URLSearchParams({ days, ...(q && { q }) })}`;

  return (
    <div className="wrap">
      <nav aria-label="Breadcrumb" className="crumbs-nav">
        <ol className="crumbs">
          <li>
            <Link href="/admin/people">People</Link>
          </li>
          <li aria-current="page">Sign-in log</li>
        </ol>
      </nav>
      <div className="page-head">
        <h1>Sign-in log</h1>
        <p>Who has been in the hub, and when. Only HQ admins can see this. Times are Eastern.</p>
      </div>

      <Notice error={problem} />

      {!visitsKept() ? (
        <p className="muted">
          The log needs the hub&rsquo;s database. <Link href="/admin/database">See how to connect it</Link>
        </p>
      ) : (
        <>
          <div className="toolbar">
            <nav className="filters" aria-label="Show">
              {PERIODS.map(([key, label]) => (
                <Link key={key} href={href(key)} className="filter" aria-current={period === key ? "true" : undefined}>
                  {label}
                </Link>
              ))}
            </nav>
            <form action="/admin/people/log" className="table-search" role="search">
              <input type="hidden" name="days" value={period} />
              <label htmlFor="log-q" className="visually-hidden">
                Search the log
              </label>
              <input id="log-q" name="q" type="search" defaultValue={q} placeholder="Search by name, email or location" />
            </form>
          </div>

          {shown.length === 0 ? (
            !problem && <p className="muted">{q ? `No visits match “${q}” in this period.` : "Nobody has been here in this period."}</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Person</th>
                    <th scope="col">Location</th>
                    <th scope="col">Signed in</th>
                    <th scope="col">First here</th>
                    <th scope="col">Last here</th>
                  </tr>
                </thead>
                {days.map((day) => (
                  <tbody key={day}>
                    <tr className="group">
                      <th scope="rowgroup" colSpan={5}>
                        {dayName(day, now)}
                      </th>
                    </tr>
                    {shown
                      .filter((v) => v.day === day)
                      .map((v) => (
                        <tr key={v.email}>
                          <th scope="row">
                            {v.name}
                            {v.name !== v.email && <span className="muted small">{v.email}</span>}
                          </th>
                          <td>{v.place ? <Link href={locationHref(v.place.name)}>{v.place.displayName}</Link> : <span className="muted">–</span>}</td>
                          <td>{v.signedInAt ? time(v.signedInAt) : <span className="muted">Still signed in</span>}</td>
                          <td>{time(v.firstAt)}</td>
                          <td>{time(v.lastAt)}</td>
                        </tr>
                      ))}
                  </tbody>
                ))}
              </table>
            </div>
          )}
          {found.length > MOST && <p className="hint spaced">Showing the newest {MOST} of {found.length.toLocaleString("en-US")}. Search for someone to see further back.</p>}
          <p className="hint spaced">
            Signing in with Google lasts 30 days, so on most days people are &ldquo;Still signed in&rdquo; and go straight to the hub. Last here can be a few minutes behind.
          </p>
        </>
      )}
    </div>
  );
}
