import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { MoveButtons } from "@/components/MoveButtons";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { activeLocations, findLocation, isFor } from "@/lib/locations";
import { currentMonth, isMonth, monthChoices, monthLabel, nextMonth, prevMonth } from "@/lib/months";
import { requireAdmin } from "@/lib/session";
import { getSettingsForAdmin } from "@/lib/settings";
import type { Script } from "@/lib/types";
import { copyMonthAction, moveScriptAction, publishAllAction, scriptAction } from "./actions";

export const metadata: Metadata = { title: "Scripts" };

type Props = { searchParams: Promise<{ month?: string; location?: string; notice?: string; error?: string }> };

export default async function ScriptsPage({ searchParams }: Props) {
  await requireAdmin();
  const [params, settings] = await Promise.all([searchParams, getSettingsForAdmin()]);
  const month = isMonth(params.month) ? params.month : currentMonth();
  const only = findLocation(settings, params.location);
  const locations = activeLocations(settings);

  const scripts = settings.allScripts.filter((s) => s.month === month && (!only || isFor(s, only.name)));
  const drafts = scripts.filter((s) => s.draft);
  const nameOf = (l: string) => findLocation(settings, l)?.displayName ?? l;

  // One group per audience: every location first, then each location (or set of locations).
  const groups = new Map<string, Script[]>();
  for (const s of scripts) {
    const key = s.locations.map(nameOf).sort().join(", ");
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  const ordered = [...groups].sort(([a], [b]) => (a === "" ? -1 : b === "" ? 1 : a.localeCompare(b)));

  const href = (changes: Record<string, string | null>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ month, location: only?.name ?? null, ...changes })) if (v) p.set(k, v);
    return `/admin/scripts?${p}`;
  };
  const newHref = `/admin/scripts/edit?month=${month}${only ? `&location=${encodeURIComponent(only.name)}` : ""}`;
  const here = { month, location: only?.name ?? "" };

  return (
    <div className="wrap">
      <div className="page-head with-action">
        <div>
          <h1>Scripts</h1>
          <p>Write each month&rsquo;s video scripts for every location, or for just the ones you pick. Drafts stay here until you publish them.</p>
        </div>
        <Link href={newHref} className="button gold">
          Write a script
        </Link>
      </div>

      <Notice notice={params.notice} error={params.error} />

      <div className="toolbar review-toolbar">
        <nav className="month-step" aria-label="Month">
          <Link href={href({ month: prevMonth(month) })} className="filter" aria-label={`Previous month, ${monthLabel(prevMonth(month))}`}>
            ←
          </Link>
          <strong>{monthLabel(month)}</strong>
          <Link href={href({ month: nextMonth(month) })} className="filter" aria-label={`Next month, ${monthLabel(nextMonth(month))}`}>
            →
          </Link>
        </nav>
        {drafts.length > 0 && (
          <form action={publishAllAction}>
            <input type="hidden" name="month" value={month} />
            <input type="hidden" name="location" value={here.location} />
            {drafts.map((s) => (
              <input key={s.ref} type="hidden" name="ref" value={s.ref} />
            ))}
            <ConfirmButton
              className="button"
              message={`Publish ${drafts.length === 1 ? "1 draft" : `${drafts.length} drafts`} for ${monthLabel(month)}? The locations they're written for will see them.`}
            >
              Publish {drafts.length === 1 ? "1 draft" : `${drafts.length} drafts`}
            </ConfirmButton>
          </form>
        )}
      </div>

      {locations.length > 0 && (
        <nav className="coverage" aria-label="Show one location">
          <Link href={href({ location: null })} aria-current={!only ? "true" : undefined}>
            <strong>All locations</strong>
            <span>{settings.allScripts.filter((s) => s.month === month).length} written</span>
          </Link>
          {locations.map((l) => {
            const theirs = settings.allScripts.filter((s) => s.month === month && isFor(s, l.name));
            const live = theirs.filter((s) => !s.draft).length;
            const waiting = theirs.length - live;
            return (
              <Link key={l.name} href={href({ location: l.name })} aria-current={only?.name === l.name ? "true" : undefined}>
                <strong>{l.displayName}</strong>
                <span className={live ? undefined : "warn"}>
                  {live ? `${live} live` : "None live"}
                  {waiting ? `, ${waiting} ${waiting === 1 ? "draft" : "drafts"}` : ""}
                </span>
              </Link>
            );
          })}
        </nav>
      )}

      {scripts.length === 0 ? (
        <div className="empty">
          <h2>
            Nothing written for {monthLabel(month)}
            {only ? ` in ${only.displayName}` : ""}
          </h2>
          <p>Start a new script, or open an earlier month and copy its scripts here.</p>
          <Link href={newHref} className="button gold">
            Write a script
          </Link>{" "}
          <Link href={href({ month: prevMonth(month) })} className="button secondary">
            See {monthLabel(prevMonth(month))}
          </Link>
        </div>
      ) : (
        <>
          {ordered.map(([audience, list]) => (
            <section key={audience} className="script-group" aria-label={audience || "Every location"}>
              <h2 className="ov-sub">{audience || "Every location"}</h2>
              <ol>
                {list.map((s, i) => (
                  <li key={s.ref} className={s.draft ? "is-draft" : undefined}>
                    <MoveButtons action={moveScriptAction} refId={s.ref} name={s.title} previous={list[i - 1]?.ref} next={list[i + 1]?.ref} hidden={here} />
                    <div className="script-row">
                      <h3>
                        <Link href={`/admin/scripts/edit?ref=${s.ref}`} className="row-link">
                          {s.title}
                        </Link>{" "}
                        <span className={`pill ${s.draft ? "pre-launch" : "open"}`}>{s.draft ? "Draft" : "Live"}</span>
                      </h3>
                      <p>{s.script.replace(/\n+/g, " ") || <span className="warn">No script written yet</span>}</p>
                      {s.length && <span className="muted small">{s.length}</span>}
                    </div>
                    <div className="row-ops">
                      <Link href={`/admin/scripts/edit?ref=${s.ref}`} className="link-button">
                        Edit
                      </Link>
                      <Link href={`/admin/scripts/edit?from=${s.ref}`} className="link-button">
                        Duplicate
                      </Link>
                      <form action={scriptAction}>
                        <input type="hidden" name="ref" value={s.ref} />
                        <input type="hidden" name="month" value={month} />
                        <input type="hidden" name="location" value={here.location} />
                        <button type="submit" name="op" value={s.draft ? "publish" : "draft"} className="link-button">
                          {s.draft ? "Publish" : "Unpublish"}
                        </button>
                      </form>
                      <form action={scriptAction}>
                        <input type="hidden" name="ref" value={s.ref} />
                        <input type="hidden" name="month" value={month} />
                        <input type="hidden" name="location" value={here.location} />
                        <input type="hidden" name="op" value="delete" />
                        <ConfirmButton
                          className="link-button danger"
                          message={`Delete "${s.title}"? This can't be undone. Any clips already uploaded for it stay in Google Drive, but the hub won't show them.`}
                        >
                          Delete
                        </ConfirmButton>
                      </form>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}

          <details className="edit-panel copy-month">
            <summary>
              Copy {scripts.length === 1 ? "this script" : `these ${scripts.length} scripts`} to another month
            </summary>
            <SaveForm action={copyMonthAction}>
              {scripts.map((s) => (
                <input key={s.ref} type="hidden" name="ref" value={s.ref} />
              ))}
              <div className="field-row">
                <div className="field">
                  <label htmlFor="copy-to">Copy to</label>
                  <select id="copy-to" name="to" defaultValue={nextMonth(month)}>
                    {monthChoices(nextMonth(month)).map((m) => (
                      <option key={m} value={m}>
                        {monthLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="copy-for">For</label>
                  <select id="copy-for" name="for" defaultValue={only?.name ?? ""}>
                    <option value="">The same locations as now</option>
                    {locations.map((l) => (
                      <option key={l.name} value={l.name}>
                        {l.displayName} only
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button type="submit" className="button">
                Copy as drafts
              </button>
            </SaveForm>
          </details>
        </>
      )}

      {only && (
        <p className="table-foot small">
          <Link href={`/videos?month=${month}&location=${encodeURIComponent(only.name)}`}>See {monthLabel(month)} the way {only.displayName} sees it</Link>
        </p>
      )}
    </div>
  );
}
