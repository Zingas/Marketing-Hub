import type { Metadata } from "next";
import Link from "next/link";
import { SplitCells } from "@/components/SplitCells";
import { asksFor, creativeStatus } from "@/lib/creative";
import { formatPlanDate } from "@/lib/dates";
import { monthMinimum, optionStatus, monthNumber, PART_LABELS, SPEND_PARTS } from "@/lib/fund";
import { formatCents } from "@/lib/money";
import { currentMonth, isMonth, monthLabel, nextMonth, prevMonth } from "@/lib/months";
import { withLocation } from "@/lib/place";
import { getRecords } from "@/lib/records";
import { requireAdmin } from "@/lib/session";
import { getSettingsForAdmin } from "@/lib/settings";
import { isAlert, launchTallies, LEVEL_LABELS, localPieces, watchAll, type Level, type Watch } from "@/lib/spend-watch";

export const metadata: Metadata = { title: "Spend tracker" };

type Props = { searchParams: Promise<{ month?: string }> };

const PILL: Record<Level, string> = { short: "pill short", close: "pill pre-launch", missing: "pill pre-launch", setup: "pill", early: "pill", ok: "pill open" };

function stage({ plan, check }: Watch, now: string) {
  if (!plan.launch) return "–";
  const n = monthNumber(plan.launch, now);
  const where = n < 0 ? `First month is ${monthLabel(check?.months[0]?.month ?? now)}` : `Month ${n} now`;
  return (
    <>
      {check?.rule.name ?? "No minimum set"}
      <span className="muted small block">{where}</span>
    </>
  );
}

/** HQ's view of every location: commitments, minimums and what was spent. */
export default async function SpendTrackerPage({ searchParams }: Props) {
  await requireAdmin();
  const [params, settings, records] = await Promise.all([searchParams, getSettingsForAdmin(), getRecords()]);
  const now = currentMonth();
  const watches = watchAll(settings, records, now);
  const alerts = watches.filter((w) => isAlert(w.level));
  const pieces = localPieces(watches, now);
  const tallies = launchTallies(watches);
  const month = isMonth(params.month) ? params.month : prevMonth(now);

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>Spend tracker</h1>
        <p>What each location has committed to, what it has spent, and whether that meets the franchise agreement&rsquo;s minimum.</p>
      </div>

      {watches.length === 0 ? (
        <p className="muted">
          No locations yet. <Link href="/admin/locations">Add the first one</Link>
        </p>
      ) : (
        <>
          <section aria-labelledby="stand-heading">
            <h2 className="list-title" id="stand-heading">
              {alerts.length ? `${alerts.length} of ${watches.length} ${watches.length === 1 ? "location needs" : "locations need"} attention` : "No location needs attention"}
            </h2>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Location</th>
                    <th scope="col">Where it stands</th>
                    <th scope="col">Stage</th>
                    <th scope="col">Local options</th>
                  </tr>
                </thead>
                <tbody>
                  {watches.map((w) => (
                    <tr key={w.place.name}>
                      <th scope="row">
                        <Link className="row-link" href={withLocation("/spend", w.place.name)}>
                          {w.place.displayName}
                        </Link>
                      </th>
                      <td>
                        <span className={PILL[w.level]}>{LEVEL_LABELS[w.level]}</span>
                        <ul className="watch-reasons">
                          {w.reasons.map((r) => (
                            <li key={r.text}>{r.text}</li>
                          ))}
                          {w.notes.map((n) => (
                            <li key={n} className="muted small">
                              {n}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td>{stage(w, now)}</td>
                      <td>
                        <Link href={withLocation("/fund", w.place.name)}>{w.looked} looked at</Link>
                        <span className="small block">
                          {w.committed.count} committed, {formatCents(w.committed.cents)}
                        </span>
                        <span className="small block">
                          {w.signed.count} signed, {formatCents(w.signed.cents)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="hint spaced">
              Close means within 10% of the minimum. A launch window is checked from the month before it begins, using what&rsquo;s planned until a month is over. Monthly minimums look at this month and the last three.
            </p>
          </section>

          <section aria-labelledby="local-heading">
            <h2 className="list-title" id="local-heading">
              Local pieces to plan around
            </h2>
            {pieces.length === 0 ? (
              <p className="muted">Nothing chosen yet. When a location checks an option on its go-to-market fund, it shows up here.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">What it is</th>
                      <th scope="col">Location</th>
                      <th scope="col">Starts</th>
                      <th scope="col" className="num">
                        Cost
                      </th>
                      <th scope="col">Creative</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pieces.map(({ place, option, cents }) => (
                      <tr key={option.id}>
                        <th scope="row">
                          {option.name}
                          <span className="muted small">
                            {option.kind}, {optionStatus(option).toLowerCase()}
                          </span>
                        </th>
                        <td>
                          <Link href={withLocation("/fund", place.name)}>{place.displayName}</Link>
                        </td>
                        <td>{option.start ? formatPlanDate(option.start, "short") : <span className="muted">No date yet</span>}</td>
                        <td className="num">{formatCents(cents)}</td>
                        <td>{creativeStatus(asksFor(records.requests, option.id))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {tallies.length > 0 && (
            <section aria-labelledby="tally-heading">
              <h2 className="list-title" id="tally-heading">
                Go-to-market tally
              </h2>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Location</th>
                      <th scope="col" className="num">
                        Paid media planned
                      </th>
                      <th scope="col" className="num">
                        Local chosen
                      </th>
                      <th scope="col" className="num">
                        Local signed
                      </th>
                      <th scope="col" className="num">
                        Spent so far
                      </th>
                      <th scope="col" className="num">
                        Minimum
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {tallies.map(({ place, check, signed }) => (
                      <tr key={place.name}>
                        <th scope="row">
                          <Link href={withLocation("/spend", place.name)}>{place.displayName}</Link>
                          <span className="muted small">
                            {monthLabel(check.months[0].month)} to {monthLabel(check.months[check.months.length - 1].month)}
                          </span>
                        </th>
                        <td className="num">{formatCents(check.planned.digital)}</td>
                        <td className="num">{formatCents(check.planned.local)}</td>
                        <td className="num">{formatCents(signed)}</td>
                        <td className="num">
                          {formatCents(check.actual.total)}
                          <span className="muted small block">{formatCents(check.actual.local)} local</span>
                        </td>
                        <td className="num">
                          {formatCents(check.minimum.total)}
                          <span className="muted small block">{formatCents(check.minimum.local)} local</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="hint spaced">Only what falls in each location&rsquo;s launch months is counted.</p>
            </section>
          )}

          <section aria-labelledby="month-heading" id="month">
            <div className="toolbar">
              <h2 className="list-title" id="month-heading">
                Spent in {monthLabel(month)}
              </h2>
              <nav className="month-step" aria-label="Month">
                <Link href={`/admin/spend?month=${prevMonth(month)}#month`}>{monthLabel(prevMonth(month))}</Link>
                {month < now && <Link href={`/admin/spend?month=${nextMonth(month)}#month`}>{monthLabel(nextMonth(month))}</Link>}
              </nav>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Location</th>
                    {SPEND_PARTS.map((p) => (
                      <th key={p} scope="col" className="num">
                        {PART_LABELS[p]}
                      </th>
                    ))}
                    <th scope="col" className="num">
                      Total
                    </th>
                    <th scope="col" className="num">
                      Minimum
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[...watches]
                    .sort((a, b) => a.place.displayName.localeCompare(b.place.displayName))
                    .map(({ place, plan }) => {
                      const check = plan.checks.find((c) => c.months.some((m) => m.month === month));
                      const m = check?.months.find((x) => x.month === month) ?? plan.loose(month);
                      return (
                        <tr key={place.name}>
                          <th scope="row">
                            <Link href={`${withLocation(`/spend?month=${month}`, place.name)}#enter`}>{place.displayName}</Link>
                          </th>
                          <SplitCells month={m} />
                          <td className="num">{m.entered ? formatCents(m.paidActual + m.localActual) : <span className="muted">Not entered</span>}</td>
                          <td className="num">{!check ? "None" : check.rule.basis === "month" ? formatCents(monthMinimum(check, m)) : <span className="muted small">Whole window</span>}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
            <p className="hint spaced">Pick a location to enter or fix its numbers. Its owner sees the same numbers on Spend against plan.</p>
          </section>
        </>
      )}
    </div>
  );
}
