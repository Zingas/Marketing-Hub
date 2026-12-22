import type { Metadata } from "next";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { audienceLabel, hasRead, readersOf } from "@/lib/announcements";
import { formatPlanDate, today } from "@/lib/dates";
import { activeLocations } from "@/lib/locations";
import { getRecordsOrEmpty } from "@/lib/records";
import { requireAdmin } from "@/lib/session";
import { getSettingsForAdmin } from "@/lib/settings";
import type { Announcement, HubLocation } from "@/lib/types";
import { deleteAnnouncementAction, saveAnnouncementAction } from "./actions";

export const metadata: Metadata = { title: "Announcements" };

type Props = { searchParams: Promise<{ notice?: string; error?: string }> };

function Fields({ id, item, locations }: { id: string; item?: Announcement; locations: HubLocation[] }) {
  return (
    <>
      <input type="hidden" name="ref" value={item?.ref ?? ""} />
      <input type="hidden" name="id" value={item?.id ?? ""} />
      <div className="field-row">
        <div className="field">
          <label htmlFor={`${id}-title`}>Title</label>
          <input id={`${id}-title`} name="title" required maxLength={120} defaultValue={item?.title ?? ""} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-date`}>Date</label>
          <input id={`${id}-date`} name="date" type="date" defaultValue={item ? item.date : today()} />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-message`}>Message</label>
        <textarea id={`${id}-message`} name="message" rows={3} maxLength={2000} defaultValue={item?.message ?? ""} />
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor={`${id}-audience`}>Who it&rsquo;s for</label>
          <select id={`${id}-audience`} name="audience" defaultValue={item?.audience ?? ""}>
            <option value="">Every location</option>
            <option value="Pre-launch">Only locations getting ready to launch</option>
            <option value="Open">Only open locations</option>
            <optgroup label="One location">
              {locations.map((l) => (
                <option key={l.name} value={l.name}>
                  {l.displayName}
                </option>
              ))}
            </optgroup>
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-url`}>Link (optional)</label>
          <input id={`${id}-url`} name="url" type="url" placeholder="https://" defaultValue={item?.url ?? ""} autoComplete="off" />
        </div>
      </div>
    </>
  );
}

export default async function AnnouncementsPage({ searchParams }: Props) {
  await requireAdmin();
  const [params, settings, records] = await Promise.all([searchParams, getSettingsForAdmin(), getRecordsOrEmpty()]);
  const locations = activeLocations(settings);
  const items = settings.announcements;

  return (
    <div className="wrap narrow">
      <div className="page-head">
        <h1>Announcements</h1>
        <p>
          Short news for your locations, on their home page under &ldquo;From the marketing team&rdquo;. Each location sees the newest three that are for them. Nobody is
          emailed.
        </p>
      </div>
      <Notice notice={params.notice} error={params.error} />

      <details className="edit-panel" open={items.length === 0} key={`add-${items.length}`}>
        <summary>Write an announcement</summary>
        <SaveForm action={saveAnnouncementAction}>
          <Fields id="new" locations={locations} />
          <button type="submit" className="button gold">
            Post it
          </button>
        </SaveForm>
      </details>

      <ul className="record-list">
        {items.map((a) => {
          const readers = readersOf(settings, a);
          const waiting = readers.filter((r) => !hasRead(records.reads, a.id, r));
          return (
          <li key={a.ref}>
            <div className="record">
              <span className="person">
                <strong>{a.title}</strong>
                <span className="muted small">
                  {a.date ? formatPlanDate(a.date) : "No date"}
                  , {audienceLabel(a.audience, locations)}
                </span>
                <span className="record-text">{a.message}</span>
              </span>
              <span className="record-meta">
                {readers.length > 0 ? `${readers.length - waiting.length} of ${readers.length} read it` : "Nobody to read it yet"}
              </span>
            </div>
            {waiting.length > 0 && (
              <details className="edit-row">
                <summary>
                  Who hasn&rsquo;t read it<span className="visually-hidden">: {a.title}</span>
                </summary>
                <ul className="plain-list">
                  {waiting.map((r) => (
                    <li key={r.email}>
                      {r.name}, {r.location}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <details className="edit-row">
              <summary>
                Edit<span className="visually-hidden"> {a.title}</span>
              </summary>
              <SaveForm action={saveAnnouncementAction}>
                <Fields id={a.ref} item={a} locations={locations} />
                <button type="submit" className="button">
                  Save
                </button>
              </SaveForm>
              <form action={deleteAnnouncementAction} className="remove-form">
                <input type="hidden" name="ref" value={a.ref} />
                <ConfirmButton className="link-button danger" message={`Delete "${a.title}"?`}>
                  Delete
                </ConfirmButton>
              </form>
            </details>
          </li>
          );
        })}
      </ul>
    </div>
  );
}
