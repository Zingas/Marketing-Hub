import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LocationPicker } from "@/components/LocationPicker";
import { NoPlace } from "@/components/NoPlace";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { formatPlanDate, today } from "@/lib/dates";
import { activeLocations } from "@/lib/locations";
import { PARTNER_KINDS, PARTNER_STATUSES } from "@/lib/partner-kinds";
import { can } from "@/lib/permissions";
import { openPlace, sameName, withLocation } from "@/lib/place";
import { getRecords, recordsEnabled } from "@/lib/records";
import type { Rec } from "@/lib/tables";
import { addNoteAction, removePartnerAction, savePartnerAction } from "./actions";

export const metadata: Metadata = { title: "Referral partners" };

type Props = { searchParams: Promise<{ location?: string; kind?: string; notice?: string; error?: string }> };

function PartnerFields({ id, partner }: { id: string; partner?: Rec<"partners"> }) {
  return (
    <>
      <div className="field-row three">
        <div className="field">
          <label htmlFor={`${id}-name`}>Name</label>
          <input id={`${id}-name`} name="name" maxLength={80} defaultValue={partner?.name ?? ""} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-company`}>Company</label>
          <input id={`${id}-company`} name="company" maxLength={100} defaultValue={partner?.company ?? ""} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-kind`}>Kind</label>
          <select id={`${id}-kind`} name="kind" defaultValue={partner?.kind || PARTNER_KINDS[0]}>
            {PARTNER_KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-phone`}>Phone</label>
          <input id={`${id}-phone`} name="phone" type="tel" maxLength={40} defaultValue={partner?.phone ?? ""} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-email`}>Email</label>
          <input id={`${id}-email`} name="email" type="email" defaultValue={partner?.email ?? ""} autoComplete="off" />
        </div>
        <Status id={id} value={partner?.status || PARTNER_STATUSES[0]} />
      </div>
      <Next id={id} step={partner?.nextStep ?? ""} date={partner?.nextDate ?? ""} />
    </>
  );
}

function Status({ id, value }: { id: string; value: string }) {
  return (
    <div className="field">
      <label htmlFor={`${id}-status`}>Where it stands</label>
      <select id={`${id}-status`} name="status" defaultValue={value}>
        {PARTNER_STATUSES.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </div>
  );
}

function Next({ id, step, date }: { id: string; step: string; date: string }) {
  return (
    <div className="field-row">
      <div className="field">
        <label htmlFor={`${id}-step`}>Next step (optional)</label>
        <input id={`${id}-step`} name="nextStep" maxLength={200} defaultValue={step} placeholder="Drop off a sample" autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor={`${id}-date`}>By when (optional)</label>
        <input id={`${id}-date`} name="nextDate" type="date" defaultValue={date} />
      </div>
    </div>
  );
}

export default async function PartnersPage({ searchParams }: Props) {
  const params = await searchParams;
  const { viewer, settings, place, canSwitch } = await openPlace("hub", params.location);
  const records = await getRecords();
  const now = today();
  const kind = PARTNER_KINDS.find((k) => k === params.kind);
  const all = place ? records.partners.filter((p) => sameName(p.location, place.name)) : [];
  // Whoever is due next comes first; people who aren't a fit go last.
  const order = (p: Rec<"partners">) => (p.status === "Not a fit" ? "z" : p.nextDate || "9");
  const list = all.filter((p) => !kind || p.kind === kind).sort((a, b) => order(a).localeCompare(order(b)) || (a.company || a.name).localeCompare(b.company || b.name));
  const canEdit = can(viewer, "work") && recordsEnabled();
  const kinds = PARTNER_KINDS.filter((k) => all.some((p) => p.kind === k));
  const href = (k?: string) => {
    const path = k ? `/partners?kind=${encodeURIComponent(k)}` : "/partners";
    return canSwitch && place ? withLocation(path, place.name) : path;
  };

  return (
    <div className="wrap narrow">
      <div className="page-head">
        <h1>Referral partners</h1>
        <p>The builders, designers and landscapers in your territory, what you last talked about, and who to call next.</p>
      </div>
      <Notice notice={params.notice} error={params.error} />
      {!place ? (
        <NoPlace viewer={viewer} />
      ) : (
        <>
          {canEdit && (
            <details className="edit-panel" key={`add-${place.name}-${all.length}`} open={!canSwitch && all.length === 0}>
              <summary>Add a partner</summary>
              <SaveForm action={savePartnerAction}>
                <input type="hidden" name="location" value={place.name} />
                <PartnerFields id="new" />
                <button type="submit" className="button gold">
                  Add them
                </button>
              </SaveForm>
            </details>
          )}
          <div className="toolbar">
            {kinds.length > 1 ? (
              <nav className="filters" aria-label="Show">
                <Link className="filter" href={href()} aria-current={!kind ? "true" : undefined}>
                  All
                </Link>
                {kinds.map((k) => (
                  <Link key={k} className="filter" href={href(k)} aria-current={kind === k ? "true" : undefined}>
                    {k}
                  </Link>
                ))}
              </nav>
            ) : (
              <span className="count">
                {all.length} {all.length === 1 ? "partner" : "partners"}
              </span>
            )}
            {canSwitch && <LocationPicker action="/partners" locations={activeLocations(settings)} current={place.name} keep={{ kind: kind ?? "" }} />}
          </div>
          {list.length === 0 ? (
            <p className="muted">No partners yet. Start with builders you already know.</p>
          ) : (
            <ul className="record-list">
              {list.map((p) => {
                const notes = records.partnerNotes.filter((n) => n.partner === p.id).sort((a, b) => b.date.localeCompare(a.date));
                const late = p.nextDate && p.nextDate < now && p.status !== "Not a fit";
                const label = p.name || p.company;
                return (
                  <li key={p.id}>
                    <div className="record">
                      <span className="person">
                        <strong>{p.name && p.company ? `${p.name}, ${p.company}` : label}</strong>
                        <span className="muted small">
                          {p.kind}
                          {p.phone && (
                            <>
                              , <a href={`tel:${p.phone.replace(/[^\d+]/g, "")}`}>{p.phone}</a>
                            </>
                          )}
                          {p.email && (
                            <>
                              , <a href={`mailto:${p.email}`}>{p.email}</a>
                            </>
                          )}
                        </span>
                        {(p.nextStep || p.nextDate) && (
                          <span className={late ? "warn small" : "small"}>
                            Next: {p.nextStep || "Get in touch"}
                            {p.nextDate ? `, ${late ? "was due" : "by"} ${formatPlanDate(p.nextDate, "short")}` : ""}
                          </span>
                        )}
                        {notes[0] && (
                          <span className="record-text">
                            {formatPlanDate(notes[0].date, "short")}: {notes[0].note}
                          </span>
                        )}
                      </span>
                      <span className="record-meta">
                        <span className={p.status === "Sending referrals" ? "pill open" : p.status === "Talking" ? "pill gold" : "pill"}>{p.status}</span>
                      </span>
                    </div>
                    {canEdit && (
                      <details className="edit-row" key={`note-${notes.length}-${p.ref}`}>
                        <summary>
                          Add a call note<span className="visually-hidden"> for {label}</span>
                        </summary>
                        <SaveForm action={addNoteAction}>
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="location" value={place.name} />
                          <div className="field">
                            <label htmlFor={`${p.id}-n-note`}>What happened</label>
                            <textarea id={`${p.id}-n-note`} name="note" rows={3} required maxLength={1000} />
                          </div>
                          <Next id={`${p.id}-n`} step="" date="" />
                          <Status id={`${p.id}-n`} value={p.status === "Not contacted" ? "Talking" : p.status} />
                          <button type="submit" className="button">
                            Save the note
                          </button>
                        </SaveForm>
                      </details>
                    )}
                    {notes.length > 1 && (
                      <details className="edit-row">
                        <summary>
                          All {notes.length} notes<span className="visually-hidden"> on {label}</span>
                        </summary>
                        <ul className="plain-list">
                          {notes.map((n) => (
                            <li key={n.id}>
                              <strong>
                                {formatPlanDate(n.date)}
                                {n.by ? `, ${n.by}` : ""}
                              </strong>
                              <br />
                              {n.note}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    {canEdit && (
                      <details className="edit-row">
                        <summary>
                          Edit<span className="visually-hidden"> {label}</span>
                        </summary>
                        <SaveForm action={savePartnerAction} key={p.ref}>
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="ref" value={p.ref} />
                          <input type="hidden" name="location" value={place.name} />
                          <PartnerFields id={p.id} partner={p} />
                          <button type="submit" className="button">
                            Save
                          </button>
                        </SaveForm>
                        <form action={removePartnerAction} className="remove-form">
                          <input type="hidden" name="id" value={p.id} />
                          <input type="hidden" name="location" value={place.name} />
                          <ConfirmButton className="link-button danger" message={`Remove ${label} and every note about them?`}>
                            Remove them
                          </ConfirmButton>
                        </form>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
