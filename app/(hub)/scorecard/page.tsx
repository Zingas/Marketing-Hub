import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LocationPicker } from "@/components/LocationPicker";
import { NoPlace } from "@/components/NoPlace";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { formatPlanDate, today } from "@/lib/dates";
import { activeLocations } from "@/lib/locations";
import { formatCents } from "@/lib/money";
import { can } from "@/lib/permissions";
import { openPlace, sameName, withLocation } from "@/lib/place";
import { getRecords, recordsEnabled } from "@/lib/records";
import { costPerAppointment, mondayOf, readGoals, readWeek, sumWeeks, type Goals } from "@/lib/scorecard";
import { pasteWeeksAction, removeWeekAction, saveGoalsAction, saveWeekAction } from "./actions";

export const metadata: Metadata = { title: "Scorecard" };

type Props = { searchParams: Promise<{ location?: string; week?: string; notice?: string; error?: string }> };

const SHOWN = 12;
const RECENT = 4;

/** A weekly average beside its goal. Costs are better when they're lower. */
function Tile({ label, value, goal, text, goalText, lowerIsBetter }: { label: string; value: number | null; goal: number; text: string; goalText: string; lowerIsBetter?: boolean }) {
  const good = value !== null && goal > 0 ? (lowerIsBetter ? value <= goal : value >= goal) : null;
  return (
    <li>
      <span className="stat-label">{label}</span>
      <strong>{text}</strong>
      <span className={`stat-note${good === false ? " warn" : good ? " ok" : ""}`}>{goal > 0 ? `${good === null ? "Goal" : good ? "At goal of" : "Goal is"} ${goalText}` : "No goal set"}</span>
    </li>
  );
}

const oneDecimal = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export default async function ScorecardPage({ searchParams }: Props) {
  const params = await searchParams;
  const { viewer, settings, place, canSwitch, href } = await openPlace("money", params.location);
  const records = await getRecords();
  const canEdit = can(viewer, "moneyEdit") && recordsEnabled();
  const hq = can(viewer, "hq");
  const weeksAt = (name: string) => records.weeks.filter((w) => sameName(w.location, name)).map(readWeek).sort((a, b) => b.week.localeCompare(a.week));
  const goalsAt = (name: string): Goals => readGoals(records.goals.find((g) => sameName(g.id, name)));

  const weeks = place ? weeksAt(place.name) : [];
  const goals = place ? goalsAt(place.name) : null;
  const recent = weeks.slice(0, RECENT);
  const sum = sumWeeks(recent);
  const cost = costPerAppointment(sum);
  const average = (n: number) => (recent.length ? n / recent.length : null);
  const editing = weeks.find((w) => w.week === params.week);
  const mark = (value: number, goal: number) => (goal > 0 ? (value >= goal ? "ok" : "warn") : undefined);

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>Scorecard</h1>
        <p>Leads, appointments and sales for each week, next to the goals in the plan.</p>
      </div>
      <Notice notice={params.notice} error={params.error} />
      {canSwitch && place && (
        <div className="toolbar">
          <h2 className="list-title">{place.displayName}</h2>
          <LocationPicker action="/scorecard" locations={activeLocations(settings)} current={place.name} />
        </div>
      )}

      {!place || !goals ? (
        <NoPlace viewer={viewer} />
      ) : (
        <>
          {weeks.length === 0 ? (
            <div className="empty">
              <h2>No weeks yet</h2>
              <p>{canEdit ? "Add the first week below, or paste a few from a spreadsheet." : "They show up here once someone adds them."}</p>
            </div>
          ) : (
            <>
              <h2 className="list-title">Weekly average, last {recent.length === 1 ? "week" : `${recent.length} weeks`}</h2>
              <ul className="stat-row">
                <Tile label="Leads" value={average(sum.leads)} goal={goals.leads} text={oneDecimal(average(sum.leads)!)} goalText={String(goals.leads)} />
                <Tile label="Appointments" value={average(sum.appointments)} goal={goals.appointments} text={oneDecimal(average(sum.appointments)!)} goalText={String(goals.appointments)} />
                <Tile label="Cost per appointment" value={cost} goal={goals.costPerAppointment} text={cost === null ? "–" : formatCents(Math.round(cost / 100) * 100)} goalText={`${formatCents(goals.costPerAppointment)} or less`} lowerIsBetter />
                <Tile label="Sales" value={average(sum.sales)} goal={goals.sales} text={oneDecimal(average(sum.sales)!)} goalText={String(goals.sales)} />
              </ul>
              <div className="table-wrap">
                <table className="data-table">
                  <caption>Week by week</caption>
                  <thead>
                    <tr>
                      <th scope="col">Week of</th>
                      {["Leads", "Appointments", "Spend", "Cost per appointment", "Sales", "Sales amount"].map((h) => (
                        <th key={h} scope="col" className="num">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(goals.leads > 0 || goals.appointments > 0 || goals.sales > 0 || goals.costPerAppointment > 0) && (
                      <tr className="group">
                        <th scope="row">Goal each week</th>
                        <td className="num">{goals.leads || ""}</td>
                        <td className="num">{goals.appointments || ""}</td>
                        <td />
                        <td className="num">{goals.costPerAppointment ? formatCents(goals.costPerAppointment) : ""}</td>
                        <td className="num">{goals.sales || ""}</td>
                        <td />
                      </tr>
                    )}
                    {weeks.slice(0, SHOWN).map((w) => {
                      const each = costPerAppointment(w);
                      return (
                        <tr key={w.id}>
                          <th scope="row">{canEdit ? <Link href={`${href(`/scorecard?week=${w.week}`)}#enter`}>{formatPlanDate(w.week)}</Link> : formatPlanDate(w.week)}</th>
                          <td className="num">
                            <span className={mark(w.leads, goals.leads)}>{w.leads}</span>
                          </td>
                          <td className="num">
                            <span className={mark(w.appointments, goals.appointments)}>{w.appointments}</span>
                          </td>
                          <td className="num">{w.spend ? formatCents(w.spend) : "–"}</td>
                          <td className="num">
                            {each === null ? "–" : <span className={goals.costPerAppointment ? (each <= goals.costPerAppointment ? "ok" : "warn") : undefined}>{formatCents(Math.round(each / 100) * 100)}</span>}
                          </td>
                          <td className="num">
                            <span className={mark(w.sales, goals.sales)}>{w.sales}</span>
                          </td>
                          <td className="num">{w.revenue ? formatCents(w.revenue) : "–"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {weeks.length > SHOWN && <p className="muted small">Showing the latest {SHOWN} of {weeks.length} weeks.</p>}
            </>
          )}

          {canEdit && (
            <section className="ov-card" id="enter" aria-labelledby="enter-heading">
              <h2 id="enter-heading">{editing ? `Change the week of ${formatPlanDate(editing.week)}` : "Add a week"}</h2>
              <SaveForm action={saveWeekAction} key={`${place.name}-${editing?.ref ?? `new-${weeks.length}`}`}>
                <input type="hidden" name="location" value={place.name} />
                <div className="field-row three">
                  <div className="field">
                    <label htmlFor="week">Any day in the week</label>
                    <input id="week" name="week" type="date" required max={today()} readOnly={Boolean(editing)} defaultValue={editing?.week ?? mondayOf(today())} />
                  </div>
                  <div className="field">
                    <label htmlFor="leads">Leads</label>
                    <input id="leads" name="leads" inputMode="numeric" defaultValue={editing?.leads ?? ""} autoComplete="off" />
                  </div>
                  <div className="field">
                    <label htmlFor="appointments">Appointments</label>
                    <input id="appointments" name="appointments" inputMode="numeric" defaultValue={editing?.appointments ?? ""} autoComplete="off" />
                  </div>
                  <div className="field">
                    <label htmlFor="sales">Sales</label>
                    <input id="sales" name="sales" inputMode="numeric" defaultValue={editing?.sales ?? ""} autoComplete="off" />
                  </div>
                  <div className="field">
                    <label htmlFor="revenue">Sales amount</label>
                    <input id="revenue" name="revenue" inputMode="decimal" defaultValue={editing ? editing.revenue / 100 : ""} autoComplete="off" />
                  </div>
                  <div className="field">
                    <label htmlFor="spend">Marketing spend</label>
                    <input id="spend" name="spend" inputMode="decimal" defaultValue={editing ? editing.spend / 100 : ""} autoComplete="off" />
                  </div>
                </div>
                <div className="form-actions">
                  <button type="submit" className="button gold">
                    Save the week
                  </button>
                  {editing && (
                    <Link href={href("/scorecard")} className="button secondary">
                      Cancel
                    </Link>
                  )}
                </div>
                {!editing && <p className="hint">Saving a week that&rsquo;s already here replaces its numbers.</p>}
              </SaveForm>
              {editing && (
                <form action={removeWeekAction} className="remove-form">
                  <input type="hidden" name="id" value={editing.id} />
                  <input type="hidden" name="location" value={place.name} />
                  <ConfirmButton className="link-button danger" message={`Remove the week of ${formatPlanDate(editing.week)}?`}>
                    Remove this week
                  </ConfirmButton>
                </form>
              )}
              {!editing && (
                <details className="edit-row">
                  <summary>Paste weeks from a spreadsheet</summary>
                  <SaveForm action={pasteWeeksAction}>
                    <input type="hidden" name="location" value={place.name} />
                    <div className="field">
                      <label htmlFor="rows">One week on each line</label>
                      <textarea id="rows" name="rows" rows={6} required spellCheck={false} className="code" placeholder={"12/14/2026  14  6  2  $15,900  $890"} />
                      <p className="hint">Copy these columns in this order: week, leads, appointments, sales, sales amount, marketing spend.</p>
                    </div>
                    <button type="submit" className="button">
                      Add these weeks
                    </button>
                  </SaveForm>
                </details>
              )}
            </section>
          )}

          {hq && recordsEnabled() && (
            <details className="edit-panel" key={`goals-${place.name}-${JSON.stringify(goals)}`}>
              <summary>Set the goals for {place.displayName}</summary>
              <SaveForm action={saveGoalsAction}>
                <input type="hidden" name="location" value={place.name} />
                <div className="field-row three">
                  <div className="field">
                    <label htmlFor="g-leads">Leads a week</label>
                    <input id="g-leads" name="leads" inputMode="numeric" defaultValue={goals.leads || ""} autoComplete="off" />
                  </div>
                  <div className="field">
                    <label htmlFor="g-appointments">Appointments a week</label>
                    <input id="g-appointments" name="appointments" inputMode="numeric" defaultValue={goals.appointments || ""} autoComplete="off" />
                  </div>
                  <div className="field">
                    <label htmlFor="g-sales">Sales a week</label>
                    <input id="g-sales" name="sales" inputMode="numeric" defaultValue={goals.sales || ""} autoComplete="off" />
                  </div>
                  <div className="field">
                    <label htmlFor="g-cost">Cost per appointment, at most</label>
                    <input id="g-cost" name="costPerAppointment" inputMode="decimal" defaultValue={goals.costPerAppointment ? goals.costPerAppointment / 100 : ""} autoComplete="off" />
                  </div>
                </div>
                <button type="submit" className="button">
                  Save the goals
                </button>
              </SaveForm>
            </details>
          )}
        </>
      )}

      {canSwitch && (
        <section className="ov-card" aria-labelledby="every-heading">
          <h2 id="every-heading">Every location, last {RECENT} weeks</h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Location</th>
                  {["Leads", "Appointments", "Cost per appointment", "Sales", "Sales amount"].map((h) => (
                    <th key={h} scope="col" className="num">
                      {h}
                    </th>
                  ))}
                  <th scope="col">Latest week</th>
                </tr>
              </thead>
              <tbody>
                {activeLocations(settings).map((l) => {
                  const list = weeksAt(l.name).slice(0, RECENT);
                  const s = sumWeeks(list);
                  const each = costPerAppointment(s);
                  return (
                    <tr key={l.name}>
                      <th scope="row">
                        <Link href={withLocation("/scorecard", l.name)}>{l.displayName}</Link>
                      </th>
                      {list.length ? (
                        <>
                          <td className="num">{s.leads}</td>
                          <td className="num">{s.appointments}</td>
                          <td className="num">{each === null ? "–" : formatCents(Math.round(each / 100) * 100)}</td>
                          <td className="num">{s.sales}</td>
                          <td className="num">{formatCents(s.revenue)}</td>
                          <td>{formatPlanDate(list[0].week, "short")}</td>
                        </>
                      ) : (
                        <td colSpan={6} className="muted">
                          No weeks yet
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
