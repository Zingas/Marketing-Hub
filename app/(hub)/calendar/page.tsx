import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LocationPicker } from "@/components/LocationPicker";
import { LocationTicks } from "@/components/LocationTicks";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { calendarFor, EVENT_KINDS, type CalendarItem } from "@/lib/calendar";
import { formatPlanDate, today } from "@/lib/dates";
import { activeLocations, findLocation } from "@/lib/locations";
import { currentMonth, isMonth, monthLabel, nextMonth, prevMonth } from "@/lib/months";
import { splitList } from "@/lib/names";
import { can } from "@/lib/permissions";
import { openPlace } from "@/lib/place";
import { getRecords, recordsEnabled } from "@/lib/records";
import type { Rec } from "@/lib/tables";
import type { HubLocation } from "@/lib/types";
import { removeEventAction, saveEventAction } from "./actions";

export const metadata: Metadata = { title: "Calendar" };

type Props = { searchParams: Promise<{ location?: string; month?: string; notice?: string; error?: string }> };

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const pad = (n: number) => String(n).padStart(2, "0");

/** The days a month's grid shows, starting on the Monday on or before the 1st. */
function gridDays(month: string): string[] {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const total = Math.ceil((lead + length) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1, 1 - lead + i));
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  });
}

function EventFields({ id, event, locations, day }: { id: string; event?: Rec<"events">; locations: HubLocation[]; day: string }) {
  return (
    <>
      <div className="field-row">
        <div className="field">
          <label htmlFor={`${id}-title`}>What&rsquo;s happening</label>
          <input id={`${id}-title`} name="title" required maxLength={120} defaultValue={event?.title ?? ""} placeholder="Spring home show" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-kind`}>Kind</label>
          <select id={`${id}-kind`} name="kind" defaultValue={event?.kind || EVENT_KINDS[0]}>
            {EVENT_KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor={`${id}-date`}>First day</label>
          <input id={`${id}-date`} name="date" type="date" required defaultValue={event?.date ?? day} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-end`}>Last day (optional)</label>
          <input id={`${id}-end`} name="end" type="date" defaultValue={event?.end ?? ""} />
        </div>
      </div>
      <LocationTicks legend="Who it's for" hint="Leave them all blank for every location." locations={locations} chosen={splitList(event?.locations ?? "")} />
      <div className="field">
        <label htmlFor={`${id}-note`}>Note (optional)</label>
        <input id={`${id}-note`} name="note" maxLength={500} defaultValue={event?.note ?? ""} autoComplete="off" />
      </div>
    </>
  );
}

export default async function CalendarPage({ searchParams }: Props) {
  const params = await searchParams;
  const { viewer, settings, place, canSwitch } = await openPlace("hub", params.location);
  const showing = canSwitch ? findLocation(settings, params.location) : place;
  const records = await getRecords();
  const now = today();
  const month = isMonth(params.month) ? params.month : currentMonth();
  const hq = can(viewer, "hq") && recordsEnabled();
  // Someone without a location only gets what's for everyone.
  const all = !canSwitch && !place ? calendarFor(viewer, { ...settings, locations: [], plan: [] }, records, null) : calendarFor(viewer, settings, records, showing);
  const days = gridDays(month);
  const inMonth = all.filter((i) => i.date.slice(0, 7) <= month && i.end.slice(0, 7) >= month);
  const on = (day: string) => all.filter((i) => i.date <= day && i.end >= day);
  const href = (m: string) => `/calendar?${new URLSearchParams({ month: m, ...(canSwitch && showing ? { location: showing.name } : {}) })}`;
  const placeNames = (i: CalendarItem) => (i.locations.length ? i.locations.map((l) => findLocation(settings, l)?.displayName ?? l).join(", ") : "Every location");
  const active = activeLocations(settings);
  const slug = (kind: string) => kind.toLowerCase().replace(/ /g, "-");

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>Calendar</h1>
        <p>Filming, campaigns, home shows, print deadlines and your own plan in one place.</p>
      </div>
      <Notice notice={params.notice} error={params.error} />
      <div className="toolbar">
        <nav className="month-step" aria-label="Month">
          <Link href={href(prevMonth(month))}>{monthLabel(prevMonth(month))}</Link>
          <strong>{monthLabel(month)}</strong>
          <Link href={href(nextMonth(month))}>{monthLabel(nextMonth(month))}</Link>
        </nav>
        {canSwitch && <LocationPicker action="/calendar" locations={active} current={showing?.name ?? ""} keep={{ month }} all />}
      </div>

      <div className="calendar" aria-hidden="true">
        {DAYS.map((d) => (
          <span key={d} className="cal-head">
            {d}
          </span>
        ))}
        {days.map((day) => (
          <div key={day} className={`cal-day${day.startsWith(month) ? "" : " other"}${day === now ? " today" : ""}`}>
            <span>{Number(day.slice(8))}</span>
            {on(day)
              .slice(0, 3)
              .map((i) => (
                <em key={i.key} className={`cal-${slug(i.kind)}`} title={i.title}>
                  {i.title}
                </em>
              ))}
            {on(day).length > 3 && <small>{on(day).length - 3} more</small>}
          </div>
        ))}
      </div>

      <h2 className="list-title">{monthLabel(month)}</h2>
      {inMonth.length === 0 ? (
        <p className="muted">Nothing on the calendar this month.</p>
      ) : (
        <ul className="record-list">
          {inMonth.map((i) => {
            const event = i.event ? records.events.find((e) => e.id === i.event) : undefined;
            return (
              <li key={i.key}>
                <div className="record">
                  <span className="person">
                    <strong>{i.href ? <Link href={i.href}>{i.title}</Link> : i.title}</strong>
                    <span className="muted small">
                      {formatPlanDate(i.date)}
                      {i.end !== i.date ? ` to ${formatPlanDate(i.end)}` : ""}
                      {canSwitch && !showing ? `, ${placeNames(i)}` : ""}
                    </span>
                    {i.note && <span className="record-text">{i.note}</span>}
                  </span>
                  <span className="record-meta">
                    <span className={`pill cal-${slug(i.kind)}`}>{i.kind}</span>
                  </span>
                </div>
                {hq && event && (
                  <details className="edit-row">
                    <summary>
                      Edit<span className="visually-hidden"> {i.title}</span>
                    </summary>
                    <SaveForm action={saveEventAction} key={event.ref}>
                      <input type="hidden" name="id" value={event.id} />
                      <input type="hidden" name="ref" value={event.ref} />
                      <EventFields id={event.id} event={event} locations={active} day={event.date} />
                      <button type="submit" className="button">
                        Save
                      </button>
                    </SaveForm>
                    <form action={removeEventAction} className="remove-form">
                      <input type="hidden" name="id" value={event.id} />
                      <ConfirmButton className="link-button danger" message={`Remove ${event.title}?`}>
                        Remove it
                      </ConfirmButton>
                    </form>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {hq && (
        <details className="edit-panel" key={`add-${records.events.length}`}>
          <summary>Add to the calendar</summary>
          <SaveForm action={saveEventAction}>
            <EventFields id="new" locations={active} day={month === now.slice(0, 7) ? now : `${month}-01`} />
            <button type="submit" className="button gold">
              Add it
            </button>
          </SaveForm>
        </details>
      )}
    </div>
  );
}
