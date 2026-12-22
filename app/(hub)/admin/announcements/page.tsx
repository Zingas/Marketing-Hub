import type { Metadata } from "next";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { formatPlanDate, today } from "@/lib/dates";
import { requireAdmin } from "@/lib/session";
import { getSettingsForAdmin } from "@/lib/settings";
import type { Announcement } from "@/lib/types";
import { deleteAnnouncementAction, saveAnnouncementAction } from "./actions";

export const metadata: Metadata = { title: "Announcements" };

type Props = { searchParams: Promise<{ notice?: string; error?: string }> };

function Fields({ id, item }: { id: string; item?: Announcement }) {
  return (
    <>
      <input type="hidden" name="ref" value={item?.ref ?? ""} />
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
      <div className="field">
        <label htmlFor={`${id}-url`}>Link (optional)</label>
        <input id={`${id}-url`} name="url" type="url" placeholder="https://" defaultValue={item?.url ?? ""} autoComplete="off" />
      </div>
    </>
  );
}

export default async function AnnouncementsPage({ searchParams }: Props) {
  await requireAdmin();
  const [params, settings] = await Promise.all([searchParams, getSettingsForAdmin()]);
  const items = settings.announcements;

  return (
    <div className="wrap narrow">
      <div className="page-head">
        <h1>Announcements</h1>
        <p>Short news for every location. The newest three show on each location&rsquo;s page under &ldquo;From the marketing team&rdquo;. Nobody is emailed.</p>
      </div>
      <Notice notice={params.notice} error={params.error} />

      <details className="edit-panel" open={items.length === 0} key={`add-${items.length}`}>
        <summary>Write an announcement</summary>
        <SaveForm action={saveAnnouncementAction}>
          <Fields id="new" />
          <button type="submit" className="button gold">
            Post it
          </button>
        </SaveForm>
      </details>

      <ul className="record-list">
        {items.map((a, i) => (
          <li key={a.ref}>
            <div className="record">
              <span className="person">
                <strong>{a.title}</strong>
                <span className="muted small">
                  {a.date ? formatPlanDate(a.date) : "No date"}
                  {i >= 3 ? ", no longer showing on location pages" : ""}
                </span>
                <span className="record-text">{a.message}</span>
              </span>
            </div>
            <details className="edit-row">
              <summary>
                Edit<span className="visually-hidden"> {a.title}</span>
              </summary>
              <SaveForm action={saveAnnouncementAction}>
                <Fields id={a.ref} item={a} />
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
        ))}
      </ul>
    </div>
  );
}
