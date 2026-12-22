import type { Metadata } from "next";
import Link from "next/link";
import { LocationPicker } from "@/components/LocationPicker";
import { NoPlace } from "@/components/NoPlace";
import { PrintButton } from "@/components/PrintButton";
import { calendarFor } from "@/lib/calendar";
import { formatPlanDate } from "@/lib/dates";
import { moneyPlan, monthMinimum } from "@/lib/fund";
import { activeLocations, scriptsFor } from "@/lib/locations";
import { formatCents } from "@/lib/money";
import { currentMonth, isMonth, monthLabel, nextMonth, prevMonth } from "@/lib/months";
import { openPlace, sameName } from "@/lib/place";
import { getRecords } from "@/lib/records";
import { costPerAppointment, readGoals, readWeek, sumWeeks } from "@/lib/scorecard";

export const metadata: Metadata = { title: "Monthly report" };

type Props = { searchParams: Promise<{ location?: string; month?: string }> };

const NEXT_SHOWN = 8;

/** One page a location can print or save: spend, leads, videos posted and what's next. */
export default async function ReportPage({ searchParams }: Props) {
  const params = await searchParams;
  const { viewer, settings, place, canSwitch, href } = await openPlace("money", params.location);
  const now = currentMonth();
  // The report is about a finished month unless someone asks for another one.
  const month = isMonth(params.month) && params.month <= now ? params.month : prevMonth(now);
  if (!place) {
    return (
      <div className="wrap">
        <div className="page-head">
          <h1>Monthly report</h1>
        </div>
        <NoPlace viewer={viewer} />
      </div>
    );
  }

  const records = await getRecords();
  const plan = moneyPlan(records, place, now);
  const check = plan.checks.find((c) => c.months.some((m) => m.month === month)) ?? null;
  const spend = check?.months.find((m) => m.month === month) ?? plan.loose(month);
  const spent = spend.paidActual + spend.localActual;
  const planned = spend.paidPlanned + spend.localPlanned;
  const minimum = check?.rule.basis === "month" ? monthMinimum(check, spend) : 0;

  const weeks = records.weeks.filter((w) => sameName(w.location, place.name) && w.week.startsWith(month)).map(readWeek);
  const results = sumWeeks(weeks);
  const cost = costPerAppointment(results);
  const goals = readGoals(records.goals.find((g) => sameName(g.id, place.name)));

  const videos = records.videos.filter((v) => sameName(v.location, place.name));
  const posted = videos.filter((v) => v.stage === "Posted" && v.postedOn.startsWith(month));
  const ready = videos.filter((v) => v.stage === "Ready");

  const upcoming = nextMonth(month);
  const next = calendarFor(viewer, settings, records, place).filter((i) => i.date.startsWith(upcoming) || (i.date < `${upcoming}-01` && i.end.startsWith(upcoming)));
  const scripts = scriptsFor(settings, place.name, upcoming).length;
  const monthHref = (m: string) => href(`/report?month=${m}`);

  return (
    <div className="wrap narrow report">
      <div className="toolbar no-print">
        <nav className="month-step" aria-label="Month">
          <Link href={monthHref(prevMonth(month))}>{monthLabel(prevMonth(month))}</Link>
          <strong>{monthLabel(month)}</strong>
          {upcoming <= now && <Link href={monthHref(upcoming)}>{monthLabel(upcoming)}</Link>}
        </nav>
        {canSwitch && <LocationPicker action="/report" locations={activeLocations(settings)} current={place.name} keep={{ month }} />}
        <PrintButton>Print or save as PDF</PrintButton>
      </div>

      <div className="page-head">
        <p className="overview-eyebrow">Zinga&rsquo;s of {place.displayName}</p>
        <h1>{monthLabel(month)}</h1>
        {month === now && <p className="muted">This month isn&rsquo;t over, so these numbers will change.</p>}
      </div>

      <section aria-labelledby="r-spend">
        <h2 id="r-spend">What was spent</h2>
        {spend.entered ? (
          <>
            <ul className="stat-row">
              <li>
                <span className="stat-label">Total</span>
                <strong>{formatCents(spent)}</strong>
                <span className="stat-note">{planned ? `${formatCents(planned)} planned` : "No plan entered"}</span>
              </li>
              <li>
                <span className="stat-label">Paid media</span>
                <strong>{formatCents(spend.paidActual)}</strong>
                <span className="stat-note">{spend.paidPlanned ? `${formatCents(spend.paidPlanned)} planned` : "No plan entered"}</span>
              </li>
              <li>
                <span className="stat-label">Local marketing</span>
                <strong>{formatCents(spend.localActual)}</strong>
                <span className="stat-note">{spend.localPlanned ? `${formatCents(spend.localPlanned)} planned` : "No plan entered"}</span>
              </li>
            </ul>
            {minimum > 0 && (
              <p>
                The minimum for the month was {formatCents(minimum)}. {spent >= minimum ? "That was met." : `Spending came in ${formatCents(minimum - spent)} under it.`}
              </p>
            )}
            {check?.rule.basis === "period" && check.minimum.total > 0 && (
              <p>
                {formatCents(check.actual.total)} spent so far toward the {formatCents(check.minimum.total)} minimum for the {check.rule.name.toLowerCase()}.
              </p>
            )}
          </>
        ) : (
          <p className="muted">
            Nobody has entered what was spent in {monthLabel(month)} yet. <Link href={`${href(`/spend?month=${month}`)}#enter`}>Enter it</Link>
          </p>
        )}
      </section>

      <section aria-labelledby="r-leads">
        <h2 id="r-leads">What came in</h2>
        {weeks.length ? (
          <>
            <ul className="stat-row">
              <li>
                <span className="stat-label">Leads</span>
                <strong>{results.leads}</strong>
                <span className="stat-note">{goals.leads ? `Goal was ${goals.leads * weeks.length}` : ""}</span>
              </li>
              <li>
                <span className="stat-label">Appointments</span>
                <strong>{results.appointments}</strong>
                <span className="stat-note">{goals.appointments ? `Goal was ${goals.appointments * weeks.length}` : ""}</span>
              </li>
              <li>
                <span className="stat-label">Cost per appointment</span>
                <strong>{cost === null ? "–" : formatCents(Math.round(cost / 100) * 100)}</strong>
                <span className="stat-note">{goals.costPerAppointment ? `Goal was ${formatCents(goals.costPerAppointment)} or less` : ""}</span>
              </li>
              <li>
                <span className="stat-label">Sales</span>
                <strong>{results.sales}</strong>
                <span className="stat-note">{results.revenue ? formatCents(results.revenue) : ""}</span>
              </li>
            </ul>
            <p className="muted small">
              From {weeks.length} {weeks.length === 1 ? "week" : "weeks"} on the scorecard that started in {monthLabel(month)}.
            </p>
          </>
        ) : (
          <p className="muted">
            No weeks on the <Link href={href("/scorecard")}>scorecard</Link> for {monthLabel(month)}.
          </p>
        )}
      </section>

      <section aria-labelledby="r-videos">
        <h2 id="r-videos">Videos posted</h2>
        {posted.length ? (
          <ul className="plain-list">
            {posted.map((v) => (
              <li key={v.id}>
                {v.postLink ? (
                  <a href={v.postLink} target="_blank" rel="noreferrer">
                    {v.title}
                  </a>
                ) : (
                  v.title
                )}
                , {formatPlanDate(v.postedOn)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">None marked as posted.</p>
        )}
        {ready.length > 0 && (
          <p>
            Ready to post now: {ready.map((v) => v.title).join(", ")}. <Link href={href("/videos")}>Get {ready.length === 1 ? "it" : "them"} here</Link>
          </p>
        )}
      </section>

      <section aria-labelledby="r-next">
        <h2 id="r-next">What&rsquo;s next in {monthLabel(upcoming)}</h2>
        {scripts > 0 && (
          <p>
            {scripts} {scripts === 1 ? "script" : "scripts"} to film. <Link href={href(`/videos?month=${upcoming}`)}>Read {scripts === 1 ? "it" : "them"}</Link>
          </p>
        )}
        {next.length ? (
          <ul className="milestones">
            {next.slice(0, NEXT_SHOWN).map((i) => (
              <li key={i.key}>
                <time dateTime={i.date}>{formatPlanDate(i.date, "short")}</time>
                <span>{i.title}</span>
              </li>
            ))}
          </ul>
        ) : (
          scripts === 0 && <p className="muted">Nothing on the calendar yet.</p>
        )}
      </section>
    </div>
  );
}
