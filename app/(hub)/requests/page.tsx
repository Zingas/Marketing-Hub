import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LocationPicker } from "@/components/LocationPicker";
import { NoPlace } from "@/components/NoPlace";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { formatPlanDate, today } from "@/lib/dates";
import { activeLocations, findLocation } from "@/lib/locations";
import { can } from "@/lib/permissions";
import { openPlace, sameName } from "@/lib/place";
import { getRecords, recordsEnabled } from "@/lib/records";
import { firstResponder } from "@/lib/outbox";
import { formatMoment, isClosed, needsReply, REQUEST_KINDS, REQUEST_STATUSES, replyBy, replyLate } from "@/lib/request-kinds";
import type { Rec } from "@/lib/tables";
import { answerAction, askAction, changeAskAction, firstResponderAction, messageAction, takeBackAction } from "./actions";

export const metadata: Metadata = { title: "Questions and requests" };

type Props = { searchParams: Promise<{ location?: string; show?: string; notice?: string; error?: string }> };

function AskFields({ id, request }: { id: string; request?: Rec<"requests"> }) {
  return (
    <>
      <div className="field-row">
        <div className="field">
          <label htmlFor={`${id}-title`}>Your question, or what you need</label>
          <input id={`${id}-title`} name="title" required maxLength={120} defaultValue={request?.title ?? ""} placeholder="Can our ads target part of a ZIP code?" autoComplete="off" />
        </div>
        {!request && (
          <div className="field">
            <label htmlFor={`${id}-kind`}>Kind</label>
            <select id={`${id}-kind`} name="kind" defaultValue="Question">
              {REQUEST_KINDS.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor={`${id}-by`}>Needed by (optional)</label>
          <input id={`${id}-by`} name="neededBy" type="date" defaultValue={request?.neededBy ?? ""} />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-details`}>Details</label>
        <textarea id={`${id}-details`} name="details" rows={4} maxLength={3000} defaultValue={request?.details ?? ""} placeholder="Anything that helps us answer. For something we make: size, how many, where it will be used and the exact words you want on it" />
      </div>
      <div className="field">
        <label htmlFor={`${id}-link`}>Link to an example or spec sheet (optional)</label>
        <input id={`${id}-link`} name="link" defaultValue={request?.link ?? ""} placeholder="https://" autoComplete="off" />
      </div>
    </>
  );
}

const pillFor = (status: string) => (status === "New" || status === "Waiting on you" ? "pill gold" : status === "Done" ? "pill open" : "pill");

export default async function RequestsPage({ searchParams }: Props) {
  const params = await searchParams;
  const { viewer, settings, place, canSwitch } = await openPlace("hub", params.location);
  const records = await getRecords();
  const review = can(viewer, "review");
  // HQ sees every location's until they pick one.
  const showing = canSwitch ? findLocation(settings, params.location) : place;
  const closed = params.show === "closed";
  const mine = records.requests.filter((r) => (showing ? sameName(r.location, showing.name) : canSwitch)).reverse();
  // HQ sees whoever has waited longest for an answer first, then what's needed soonest.
  const waited = (r: Rec<"requests">) => (review && needsReply(r) ? r.waitingSince || r.createdOn : "9");
  const open = mine.filter((r) => !isClosed(r.status)).sort((a, b) => waited(a).localeCompare(waited(b)) || (a.neededBy || "9").localeCompare(b.neededBy || "9"));
  const list = closed ? mine.filter((r) => isClosed(r.status)) : open;
  const now = today();
  const askFor = canSwitch ? showing : place;
  const href = (show: string) => {
    const q = new URLSearchParams({ ...(canSwitch && showing ? { location: showing.name } : {}), ...(show ? { show } : {}) }).toString();
    return `/requests${q ? `?${q}` : ""}`;
  };
  const answerers = settings.users.filter((u) => can(u, "review"));
  const team = answerers.map((u) => u.name || u.email);
  const first = review ? firstResponder(settings, records.options) : null;

  return (
    <div className="wrap narrow">
      <div className="page-head">
        <h1>Questions and requests</h1>
        <p>{review ? "What locations have asked. Answer here instead of by email, so everyone can see it's been answered." : "Ask the marketing team anything, or ask for a wrap, a sign, a local ad or a design. The answers show up here."}</p>
      </div>
      <Notice notice={params.notice} error={params.error} />

      {!canSwitch && !place ? (
        <NoPlace viewer={viewer} />
      ) : (
        <>
          {askFor && can(viewer, "work") && recordsEnabled() && (
            <details className="edit-panel" key={`ask-${mine.length}`} open={!canSwitch && mine.length === 0}>
              <summary>{canSwitch ? `Add a request for ${askFor.displayName}` : "Ask a question or make a request"}</summary>
              <SaveForm action={askAction}>
                <input type="hidden" name="location" value={askFor.name} />
                <AskFields id="new" />
                <button type="submit" className="button gold">
                  Send it
                </button>
              </SaveForm>
            </details>
          )}

          {can(viewer, "hq") && recordsEnabled() && (
            <details className="edit-panel">
              <summary>New questions go to {first ? first.name || first.email : "anyone on the team"}</summary>
              <form action={firstResponderAction}>
                <div className="field">
                  <label htmlFor="first-responder">Who answers first</label>
                  <select id="first-responder" name="email" defaultValue={first?.email ?? ""} key={first?.email ?? ""}>
                    <option value="">Anyone on the team</option>
                    {answerers.map((u) => (
                      <option key={u.email} value={u.email}>
                        {u.name || u.email}
                      </option>
                    ))}
                  </select>
                  <p className="hint">They&rsquo;re put down as having each new question, and can hand it to someone else. HQ admins and reviewers can answer.</p>
                </div>
                <button type="submit" className="button">
                  Save
                </button>
              </form>
            </details>
          )}

          <div className="toolbar">
            <nav className="filters" aria-label="Show">
              <Link className="filter" href={href("")} aria-current={!closed ? "true" : undefined}>
                Open ({open.length})
              </Link>
              <Link className="filter" href={href("closed")} aria-current={closed ? "true" : undefined}>
                Closed ({mine.length - open.length})
              </Link>
            </nav>
            {canSwitch && <LocationPicker action="/requests" locations={activeLocations(settings)} current={showing?.name ?? ""} keep={{ show: closed ? "closed" : "" }} all />}
          </div>

          {list.length === 0 ? (
            <p className="muted">{closed ? "Nothing closed yet." : "Nothing open."}</p>
          ) : (
            <ul className="record-list">
              {list.map((r) => {
                const late = !closed && r.neededBy && r.neededBy < now;
                const due = review ? replyBy(r) : "";
                const notes = records.requestNotes.filter((n) => n.request === r.id);
                return (
                  <li key={r.ref} id={r.id}>
                    <div className="record">
                      <span className="person">
                        <strong>{r.title}</strong>
                        <span className="muted small">
                          {r.kind}
                          {canSwitch ? `, ${findLocation(settings, r.location)?.displayName ?? (r.location || "location not known")}` : ""}, asked {r.askedAt ? formatMoment(r.askedAt) : formatPlanDate(r.createdOn, "short")}
                          {r.createdBy ? ` by ${r.createdBy}` : ""}
                        </span>
                        {r.neededBy && (
                          <span className={late ? "warn small" : "muted small"}>
                            {late ? "Was needed" : "Needed"} by {formatPlanDate(r.neededBy)}
                          </span>
                        )}
                        {due && (
                          <span className={replyLate(r, now) ? "warn small" : "muted small"}>
                            {replyLate(r, now) ? "Answer was due" : "Answer by"} {formatPlanDate(due, "short")}
                          </span>
                        )}
                        {review && !r.location && <span className="warn small">The hub doesn&rsquo;t know who this is, so an answer here won&rsquo;t reach them. Reply where they wrote, and add them on the People page.</span>}
                        {r.details && <span className="record-text">{r.details}</span>}
                        {r.link && (
                          <a href={r.link} target="_blank" rel="noreferrer">
                            {r.link.includes("cozee") ? "Open it in Cozee" : "Open the example"}
                          </a>
                        )}
                        {review && r.cozee && (
                          <a href={r.cozee} target="_blank" rel="noreferrer">
                            Open the Cozee task
                          </a>
                        )}
                        {r.reply && (
                          <span className="record-text">
                            <strong>From HQ:</strong> {r.reply}
                          </span>
                        )}
                        {notes.map((n) => (
                          <span className="record-text message" key={n.id}>
                            <strong>{n.side === "HQ" ? `${n.by}, marketing team` : n.by}</strong> <span className="muted small">{formatMoment(n.at)}</span>
                            {`\n${n.text}`}
                          </span>
                        ))}
                      </span>
                      <span className="record-meta">
                        <span className={pillFor(r.status)}>{r.status === "Waiting on you" && canSwitch ? "Waiting on them" : r.status}</span>{" "}
                        <span className="muted small">{r.owner || (isClosed(r.status) ? "" : "Nobody has it yet")}</span>
                      </span>
                    </div>
                    {review && recordsEnabled() ? (
                      <details className="edit-row">
                        <summary>
                          Answer<span className="visually-hidden">: {r.title}</span>
                        </summary>
                        <SaveForm action={answerAction}>
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="ref" value={r.ref} />
                          <input type="hidden" name="back" value={href(closed ? "closed" : "")} />
                          <div className="field-row">
                            <div className="field">
                              <label htmlFor={`${r.id}-status`}>Status</label>
                              <select id={`${r.id}-status`} name="status" defaultValue={r.status}>
                                {REQUEST_STATUSES.map((s) => (
                                  <option key={s} value={s}>
                                    {s === "Waiting on you" ? "Waiting on the location" : s}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="field">
                              <label htmlFor={`${r.id}-owner`}>Who has it</label>
                              <input id={`${r.id}-owner`} name="owner" list="team" maxLength={80} defaultValue={r.owner} autoComplete="off" />
                            </div>
                          </div>
                          <div className="field">
                            <label htmlFor={`${r.id}-reply`}>Write to the location (optional)</label>
                            <textarea id={`${r.id}-reply`} name="reply" rows={4} maxLength={3000} />
                          </div>
                          <div className="field">
                            <label htmlFor={`${r.id}-cozee`}>Cozee task link (optional)</label>
                            <input id={`${r.id}-cozee`} name="cozee" maxLength={500} defaultValue={r.cozee} autoComplete="off" />
                          </div>
                          <button type="submit" className="button">
                            Save
                          </button>
                        </SaveForm>
                      </details>
                    ) : (
                      can(viewer, "work") &&
                      !isClosed(r.status) && (
                        <>
                          <details className="edit-row" open={r.status === "Waiting on you"}>
                            <summary>
                              Write back<span className="visually-hidden">: {r.title}</span>
                            </summary>
                            <SaveForm action={messageAction}>
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="location" value={r.location} />
                              <div className="field">
                                <label htmlFor={`${r.id}-message`}>Your message</label>
                                <textarea id={`${r.id}-message`} name="message" rows={3} maxLength={3000} required />
                              </div>
                              <button type="submit" className="button">
                                Send
                              </button>
                            </SaveForm>
                          </details>
                          <details className="edit-row">
                            <summary>
                              Change it<span className="visually-hidden">: {r.title}</span>
                            </summary>
                            <SaveForm action={changeAskAction}>
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="ref" value={r.ref} />
                              <input type="hidden" name="location" value={r.location} />
                              <AskFields id={r.id} request={r} />
                              <button type="submit" className="button">
                                Save
                              </button>
                            </SaveForm>
                            <form action={takeBackAction} className="remove-form">
                              <input type="hidden" name="id" value={r.id} />
                              <input type="hidden" name="location" value={r.location} />
                              <ConfirmButton className="link-button danger" message={`Take back "${r.title}"?`}>
                                I don&rsquo;t need this anymore
                              </ConfirmButton>
                            </form>
                          </details>
                        </>
                      )
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {review && (
            <datalist id="team">
              {team.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          )}
        </>
      )}
    </div>
  );
}
