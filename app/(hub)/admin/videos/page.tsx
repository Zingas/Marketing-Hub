import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/Notice";
import { formatBytes, formatDate } from "@/lib/assets";
import { isDemo } from "@/lib/config";
import { activeLocations, findLocation, locationHref } from "@/lib/locations";
import { currentMonth, isMonth, monthLabel, nextMonth } from "@/lib/months";
import { requireAdmin } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { loadClips } from "@/lib/social";
import type { HubLocation, Script, Upload } from "@/lib/types";
import { driveFolderLink, MAX_REVIEW_NOTE, uploadsEnabled } from "@/lib/uploads";
import { reviewAction } from "./actions";

export const metadata: Metadata = { title: "Video reviews" };

type Props = { searchParams: Promise<{ month?: string; location?: string; show?: string; notice?: string; error?: string }> };

interface Row {
  location: HubLocation;
  scripts: Script[];
  uploads: Record<string, Upload[]>;
  folderLink: string | null;
  problem?: string;
}

function prevMonth(month: string) {
  const [y, m] = month.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

export default async function VideoReviewsPage({ searchParams }: Props) {
  await requireAdmin();
  const [params, settings] = await Promise.all([searchParams, getSettings()]);
  const month = isMonth(params.month) ? params.month : currentMonth();
  const only = findLocation(settings, params.location);
  const waitingOnly = params.show === "waiting";
  const locations = only ? [only] : activeLocations(settings);

  const rows: Row[] = uploadsEnabled()
    ? await Promise.all(
        locations.map(async (location) => {
          try {
            const { scripts, folders, uploads } = await loadClips(settings, location.name, month);
            return { location, scripts, uploads, folderLink: folders ? driveFolderLink(folders.monthFolderId) : null };
          } catch (error) {
            console.error(`Clips for ${location.name} unavailable:`, error);
            return { location, scripts: [], uploads: {}, folderLink: null, problem: "Google Drive isn't responding for this location." };
          }
        }),
      )
    : [];

  const allClips = rows.flatMap((r) => Object.values(r.uploads).flat());
  const waiting = allClips.filter((c) => !c.review).length;
  const approved = allClips.filter((c) => c.review === "approved").length;
  const reshoot = allClips.filter((c) => c.review === "reshoot").length;

  const href = (changes: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const merged = { month, location: only?.name ?? null, show: waitingOnly ? "waiting" : null, ...changes };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    return `/admin/videos?${p}`;
  };
  const back = href({});

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>Video reviews</h1>
        <p>
          Every location&rsquo;s clips for the month, script by script. Approve the keepers or ask for a reshoot with a short note; the location sees
          your review under the clip on their Videos page.
        </p>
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
        <nav className="filters" aria-label="Show">
          <Link href={href({ show: null })} className="filter" aria-current={!waitingOnly ? "true" : undefined}>
            All clips <span className="count">{allClips.length}</span>
          </Link>
          <Link href={href({ show: "waiting" })} className="filter" aria-current={waitingOnly ? "true" : undefined}>
            Waiting for review <span className="count">{waiting}</span>
          </Link>
        </nav>
        <form action="/admin/videos" className="location-picker">
          <input type="hidden" name="month" value={month} />
          {waitingOnly && <input type="hidden" name="show" value="waiting" />}
          <label htmlFor="rv-location">Location</label>
          <select id="rv-location" name="location" defaultValue={only?.name ?? ""}>
            <option value="">All locations</option>
            {activeLocations(settings).map((l) => (
              <option key={l.name} value={l.name}>
                {l.displayName}
              </option>
            ))}
          </select>
          <button type="submit" className="button secondary">
            Show
          </button>
        </form>
      </div>

      {!uploadsEnabled() ? (
        <div className="empty">
          <h2>Uploads aren&rsquo;t set up</h2>
          <p>Set HUB_UPLOADS_FOLDER_ID (README → Video uploads and reviews).</p>
        </div>
      ) : (
        <>
          <p className="review-summary">
            <span>
              <strong>{allClips.length}</strong> {allClips.length === 1 ? "clip" : "clips"}
            </span>
            <span>
              <strong>{waiting}</strong> waiting
            </span>
            <span>
              <strong>{approved}</strong> approved
            </span>
            <span>
              <strong>{reshoot}</strong> reshoot requested
            </span>
          </p>
          {isDemo && <p className="muted small">Demo mode: clips can&rsquo;t play here, but reviews save until the server restarts.</p>}

          {rows.map((row) => {
            const withClips = row.scripts.filter((s) => (row.uploads[s.id] ?? []).length > 0).length;
            return (
              <section key={row.location.name} className="review-location" aria-labelledby={`rv-${row.location.name}`}>
                <div className="section-head">
                  <h2 id={`rv-${row.location.name}`}>
                    <Link href={locationHref(row.location.name)}>Zinga&rsquo;s of {row.location.displayName}</Link>
                  </h2>
                  <span className="muted small">
                    {row.scripts.length ? `${withClips} of ${row.scripts.length} scripts have clips` : "No scripts this month"}
                    {row.folderLink ? (
                      <>
                        {" · "}
                        <a href={row.folderLink} target="_blank" rel="noreferrer">
                          Drive folder
                        </a>
                      </>
                    ) : null}
                  </span>
                </div>
                {row.problem && <p className="muted">{row.problem}</p>}
                {row.scripts.map((script) => {
                  const clips = (row.uploads[script.id] ?? []).filter((c) => !waitingOnly || !c.review);
                  if (waitingOnly && clips.length === 0) return null;
                  return (
                    <div key={script.id} className="review-script">
                      <h3>{script.title}</h3>
                      {clips.length === 0 ? (
                        <p className="muted small">Nothing uploaded yet.</p>
                      ) : (
                        <ul className="clip-grid">
                          {clips.map((clip) => (
                            <li key={clip.id} id={clip.id} className={`clip ${clip.review ?? "waiting"}`}>
                              {!isDemo && clip.mimeType.startsWith("video/") ? (
                                <video controls preload="none" src={`/api/admin/clips/${encodeURIComponent(clip.id)}`} />
                              ) : !isDemo && clip.mimeType.startsWith("image/") ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={`/api/admin/clips/${encodeURIComponent(clip.id)}`} alt="" loading="lazy" />
                              ) : (
                                <div className="clip-placeholder" aria-hidden="true">
                                  ▶
                                </div>
                              )}
                              <div className="clip-info">
                                <strong>{clip.name}</strong>
                                <span className="muted small">
                                  {[clip.uploadedBy, formatDate(clip.createdTime), formatBytes(clip.size)].filter(Boolean).join(" · ")}
                                </span>
                                {clip.review && (
                                  <span className={`review-tag ${clip.review}`}>
                                    {clip.review === "approved" ? "Approved" : "Reshoot requested"}
                                    {clip.reviewNote ? <span className="review-note">{clip.reviewNote}</span> : null}
                                  </span>
                                )}
                              </div>
                              <form action={reviewAction} className="review-form">
                                <input type="hidden" name="file" value={clip.id} />
                                <input type="hidden" name="back" value={back} />
                                <label className="visually-hidden" htmlFor={`note-${clip.id}`}>
                                  Note for {clip.name}
                                </label>
                                <input
                                  id={`note-${clip.id}`}
                                  name="note"
                                  maxLength={MAX_REVIEW_NOTE}
                                  defaultValue={clip.reviewNote ?? ""}
                                  placeholder="Note for a reshoot (optional)"
                                />
                                <div className="review-buttons">
                                  <button type="submit" name="decision" value="approved" className="button small">
                                    Approve
                                  </button>
                                  <button type="submit" name="decision" value="reshoot" className="button secondary small">
                                    Needs a reshoot
                                  </button>
                                  {clip.review && (
                                    <button type="submit" name="decision" value="clear" className="link-button">
                                      Clear
                                    </button>
                                  )}
                                </div>
                              </form>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}
