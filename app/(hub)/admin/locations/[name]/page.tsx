import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmButton } from "@/components/ConfirmButton";
import { DocUploader } from "@/components/DocUploader";
import { LocationFields } from "@/components/LocationFields";
import { Notice } from "@/components/Notice";
import { PlanEditor } from "@/components/PlanEditor";
import { formatBytes, formatDate } from "@/lib/assets";
import { formatPlanDate } from "@/lib/dates";
import { docsEnabled, docsFolder, docsFolderLink, listDocs } from "@/lib/location-files";
import { findLocation, isFor, peopleAt, planFor, scriptsFor } from "@/lib/locations";
import { currentMonth, monthLabel, nextMonth } from "@/lib/months";
import { ROLE_LABELS, worksAcrossLocations } from "@/lib/permissions";
import { requireAdmin } from "@/lib/session";
import { getSettingsForAdmin } from "@/lib/settings";
import type { LocationDoc } from "@/lib/types";
import { addPersonAction, docAction, removePersonAction, saveDetailsAction, setPositionAction, setStatusAction } from "../actions";

type Props = { params: Promise<{ name: string }>; searchParams: Promise<{ notice?: string; error?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: decodeURIComponent((await params).name) };
}

function Hidden({ location }: { location: string }) {
  return <input type="hidden" name="location" value={location} />;
}

export default async function LocationPage({ params, searchParams }: Props) {
  await requireAdmin();
  const [{ name }, query, settings] = await Promise.all([params, searchParams, getSettingsForAdmin()]);
  const location = findLocation(settings, decodeURIComponent(name));
  if (!location) notFound();

  const display = location.displayName || location.name;
  const people = peopleAt(settings, location.name);
  const plan = planFor(settings, location.name);
  const month = currentMonth();
  const upcoming = nextMonth(month);
  const scriptsNow = scriptsFor(settings, location.name, month).length;
  const scriptsNext = scriptsFor(settings, location.name, upcoming).length;

  let docs: LocationDoc[] | null = null;
  let folderLink: string | null = null;
  let docsProblem: string | null = null;
  if (!docsEnabled()) {
    docsProblem = "Documents need a Shared Drive to live in. Set HUB_UPLOADS_FOLDER_ID (README → Location documents).";
  } else {
    try {
      docs = await listDocs(location.name, true);
      folderLink = docsFolderLink(await docsFolder(location.name));
    } catch (error) {
      console.error("Location documents unavailable:", error);
      docsProblem = `Google Drive isn't responding right now.${error instanceof Error ? ` (${error.message.slice(0, 160)})` : ""}`;
    }
  }

  const shelf = docsEnabled()
    ? await listDocs(location.name, true, "shelf").catch((error) => {
        console.error("Shelf unavailable:", error);
        return null;
      })
    : [];

  const checklist = [
    { done: Boolean(location.launchDate), label: "Launch date set" },
    { done: people.some((p) => p.position === "Owner"), label: "Owner added" },
    { done: Boolean(docs?.some((d) => d.pinned && !d.hidden)), label: "Year-one plan uploaded and pinned" },
    { done: plan.stats.length > 0 || plan.milestones.length > 0, label: "Plan numbers and dates added" },
    { done: scriptsNow > 0, label: `Scripts live for ${monthLabel(month)}` },
    { done: scriptsNext > 0, label: `Scripts live for ${monthLabel(upcoming)}` },
  ];
  const archived = location.status === "Archived";

  return (
    <div className="wrap">
      <nav aria-label="Breadcrumb" className="crumbs-nav">
        <ol className="crumbs">
          <li>
            <Link href="/admin/locations">Locations</Link>
          </li>
          <li aria-current="page">{display}</li>
        </ol>
      </nav>

      <div className="page-head with-action">
        <div>
          <h1>
            Zinga&rsquo;s of {display} <span className={`pill ${location.status.toLowerCase()}`}>{location.status}</span>
          </h1>
          <p>
            {location.name}
            {location.launchDate ? ` · launches ${formatPlanDate(location.launchDate)}` : ""}
            {location.territory ? ` · ${location.territory}` : ""}
          </p>
        </div>
        <Link href={`/?as=${encodeURIComponent(location.name)}`} className="button secondary">
          View their page
        </Link>
      </div>

      <Notice notice={query.notice} error={query.error} />

      <div className="admin-grid">
        <div className="admin-main">
          <section className="ov-card" aria-labelledby="people-heading">
            <h2 id="people-heading">People</h2>
            <p className="muted small">
              These email addresses can sign in with Google and see this location&rsquo;s page, plans and videos. Anyone not on the list can&rsquo;t.
            </p>
            {people.length > 0 ? (
              <ul className="people-admin">
                {people.map((p) => (
                  <li key={p.email}>
                    <span className="avatar" aria-hidden="true">
                      {(p.name || p.email).slice(0, 1).toUpperCase()}
                    </span>
                    <span className="person">
                      <strong>{p.name || p.email}</strong>
                      <span className="muted small">
                        {p.email}
                         · {ROLE_LABELS[p.role]}
                      </span>
                    </span>
                    <form action={setPositionAction} className="inline-form">
                      <Hidden location={location.name} />
                      <input type="hidden" name="email" value={p.email} />
                      <label className="visually-hidden" htmlFor={`pos-${p.email}`}>
                        Position for {p.email}
                      </label>
                      <select id={`pos-${p.email}`} name="position" defaultValue={p.position === "Owner" ? "Owner" : "Team"}>
                        <option>Owner</option>
                        <option>Team</option>
                      </select>
                      <button type="submit" className="link-button">
                        Save
                      </button>
                    </form>
                    <form action={removePersonAction}>
                      <Hidden location={location.name} />
                      <input type="hidden" name="email" value={p.email} />
                      <ConfirmButton
                        className="link-button danger"
                        message={
                          worksAcrossLocations(p.role)
                            ? `Unlink ${p.email} from ${display}? They keep their HQ access.`
                            : `Remove ${p.email}? They won't be able to sign in to the hub anymore.`
                        }
                      >
                        Remove
                      </ConfirmButton>
                    </form>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="warn">No one can see this location yet.</p>
            )}
            <form action={addPersonAction} className="add-person">
              <Hidden location={location.name} />
              <div className="field">
                <label htmlFor="email">Email</label>
                <input id="email" name="email" type="email" required placeholder="owner@example.com" autoComplete="off" />
              </div>
              <div className="field">
                <label htmlFor="personName">Name</label>
                <input id="personName" name="personName" maxLength={80} placeholder="First Last" autoComplete="off" />
              </div>
              <div className="field">
                <label htmlFor="position">Position</label>
                <select id="position" name="position" defaultValue={people.some((p) => p.position === "Owner") ? "Team" : "Owner"}>
                  <option>Owner</option>
                  <option>Team</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="role">Access</label>
                <select id="role" name="role" defaultValue="">
                  <option value="">Usual for their position</option>
                  <option value="franchisee">{ROLE_LABELS.franchisee}</option>
                  <option value="manager">{ROLE_LABELS.manager}</option>
                  <option value="viewer">{ROLE_LABELS.viewer}</option>
                </select>
              </div>
              <button type="submit" className="button">
                Add person
              </button>
            </form>
            <p className="muted small">
              Owners get the budget and plan documents. Team members get everything else for the location unless you pick something different. They sign in with this exact Google account. Adding someone doesn&rsquo;t email them; let them know the hub address yourself.
            </p>
          </section>

          <section className="ov-card" aria-labelledby="scripts-heading">
            <div className="section-head">
              <h2 id="scripts-heading">Video scripts</h2>
              <Link href={`/admin/videos?location=${encodeURIComponent(location.name)}`}>Review clips</Link>
            </div>
            {[month, upcoming].map((m) => {
              const scripts = settings.allScripts.filter((s) => s.month === m && isFor(s, location.name));
              return (
                <div key={m} className="month-scripts">
                  <h3 className="ov-sub">
                    <Link href={`/admin/scripts?month=${m}&location=${encodeURIComponent(location.name)}`}>{monthLabel(m)}</Link>
                  </h3>
                  {scripts.length === 0 ? (
                    <p className="muted small">Nothing written yet.</p>
                  ) : (
                    <ul className="record-list compact">
                      {scripts.map((s) => (
                        <li key={s.ref}>
                          <Link href={`/admin/scripts/edit?ref=${s.ref}`} className="row-link">
                            {s.title}
                          </Link>{" "}
                          {s.draft && <span className="pill pre-launch">Draft</span>}{" "}
                          {!s.locations.length && <span className="muted small">Every location</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  <Link className="small" href={`/admin/scripts/edit?month=${m}&location=${encodeURIComponent(location.name)}`}>
                    Write one for {monthLabel(m)}
                  </Link>
                </div>
              );
            })}
          </section>

          <PlanEditor location={location.name} plan={plan} />

          <section className="ov-card" aria-labelledby="docs-heading">
            <div className="section-head">
              <h2 id="docs-heading">Documents</h2>
              {folderLink && (
                <a href={folderLink} target="_blank" rel="noreferrer">
                  Open the folder in Drive
                </a>
              )}
            </div>
            <p className="muted small">
              The pinned document is shown as their marketing plan at the top of the page. Hidden documents stay in Drive but aren&rsquo;t shown to the
              location.
            </p>
            {docsProblem ? (
              <p className="muted">{docsProblem}</p>
            ) : (
              <>
                {docs && docs.length > 0 ? (
                  <ul className="doc-admin">
                    {docs.map((d) => (
                      <li key={d.id} className={d.hidden ? "is-hidden" : undefined}>
                        <span className="doc-name">
                          <a href={`/api/locations/files/${encodeURIComponent(d.id)}?location=${encodeURIComponent(location.name)}&inline=1`} target="_blank" rel="noreferrer">
                            {d.name}
                          </a>
                          {d.pinned && <span className="pill gold">Plan</span>}
                          {d.hidden && <span className="pill">Hidden</span>}
                          <span className="muted small">
                            {[formatBytes(d.size), `updated ${formatDate(d.modifiedTime)}`].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span className="doc-ops">
                          {(
                            [
                              [d.pinned ? "unpin" : "pin", d.pinned ? "Unpin" : "Pin as plan"],
                              [d.hidden ? "show" : "hide", d.hidden ? "Show" : "Hide"],
                            ] as const
                          ).map(([op, label]) => (
                            <form key={op} action={docAction}>
                              <Hidden location={location.name} />
                              <input type="hidden" name="file" value={d.id} />
                              <input type="hidden" name="op" value={op} />
                              <button type="submit" className="link-button">
                                {label}
                              </button>
                            </form>
                          ))}
                          <form action={docAction}>
                            <Hidden location={location.name} />
                            <input type="hidden" name="file" value={d.id} />
                            <input type="hidden" name="op" value="remove" />
                            <ConfirmButton className="link-button danger" message={`Move ${d.name} to the trash in Google Drive?`}>
                              Remove
                            </ConfirmButton>
                          </form>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">No documents yet. Start with the year-one marketing plan.</p>
                )}
                <DocUploader location={location.name} />
              </>
            )}
          </section>

          <section className="ov-card" aria-labelledby="shelf-heading">
            <h2 id="shelf-heading">Files made for {display}</h2>
            <p className="muted small">Its own logo, sign, wrap and card files. They show under &ldquo;Made for {display}&rdquo; on the Library and Brand pages. Only HQ and people at this location see them.</p>
            {shelf === null ? (
              <p className="muted">Google Drive isn&rsquo;t responding. Reload in a minute.</p>
            ) : (
              <>
                {shelf.length > 0 ? (
                  <ul className="doc-admin">
                    {shelf.map((d) => (
                      <li key={d.id}>
                        <span className="doc-name">
                          <a href={`/api/locations/files/${encodeURIComponent(d.id)}?shelf=1&location=${encodeURIComponent(location.name)}&inline=1`} target="_blank" rel="noreferrer">
                            {d.name}
                          </a>
                          <span className="muted small">{[formatBytes(d.size), `updated ${formatDate(d.modifiedTime)}`].filter(Boolean).join(" · ")}</span>
                        </span>
                        <span className="doc-ops">
                          <form action={docAction}>
                            <Hidden location={location.name} />
                            <input type="hidden" name="file" value={d.id} />
                            <input type="hidden" name="op" value="remove-shelf" />
                            <ConfirmButton className="link-button danger" message={`Move ${d.name} to the trash in Google Drive?`}>
                              Remove
                            </ConfirmButton>
                          </form>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">Nothing added yet.</p>
                )}
                {docsEnabled() && <DocUploader location={location.name} shelf />}
              </>
            )}
          </section>

          <section className="ov-card" aria-labelledby="details-heading">
            <h2 id="details-heading">Details</h2>
            <form action={saveDetailsAction} className="details-form">
              <Hidden location={location.name} />
              <LocationFields location={location} />
              <div className="form-actions">
                <button type="submit" className="button">
                  Save details
                </button>
              </div>
            </form>
          </section>
        </div>

        <aside className="admin-aside">
          <section className="aside-block" aria-labelledby="setup-heading">
            <h2 id="setup-heading">Setup</h2>
            <ul className="checklist">
              {checklist.map((c) => (
                <li key={c.label} className={c.done ? "done" : undefined}>
                  <span className="check" aria-hidden="true">
                    {c.done ? "✓" : ""}
                  </span>
                  {c.label}
                  <span className="visually-hidden">{c.done ? " (done)" : " (not done)"}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="aside-block" aria-labelledby="archive-heading">
            <h2 id="archive-heading">{archived ? "Archived" : "Archive"}</h2>
            <p className="muted small">
              {archived
                ? "Its people can't sign in. Restoring gives them access again."
                : "Archiving locks this location's people out of the hub. Nothing is deleted, and you can restore it."}
            </p>
            <form action={setStatusAction}>
              <Hidden location={location.name} />
              <input type="hidden" name="status" value={archived ? "Open" : "Archived"} />
              {archived ? (
                <button type="submit" className="button secondary">
                  Restore {display}
                </button>
              ) : (
                <ConfirmButton className="button secondary danger" message={`Archive ${display}? Its people won't be able to sign in.`}>
                  Archive {display}
                </ConfirmButton>
              )}
            </form>
          </section>
        </aside>
      </div>
    </div>
  );
}
