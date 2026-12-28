import Link from "next/link";
import { formatBytes, formatDate } from "@/lib/assets";
import { hasRead, newsFor } from "@/lib/announcements";
import { daysBetween, formatPlanDate, today } from "@/lib/dates";
import { docsEnabled, listDocs } from "@/lib/location-files";
import { locationHref, peopleAt, planFor, scriptsFor } from "@/lib/locations";
import { currentMonth, monthLabel, nextMonth } from "@/lib/months";
import { can } from "@/lib/permissions";
import { withLocation } from "@/lib/place";
import { getRecordsOrEmpty } from "@/lib/records";
import { loadClips } from "@/lib/social";
import type { HubLocation, HubSettings, LocationDoc, PlanItem, Viewer } from "@/lib/types";
import { uploadsEnabled } from "@/lib/uploads";
import { FinishedVideos } from "./FinishedVideos";
import { FundGlance } from "./FundGlance";
import { News } from "./News";
import { Notice } from "./Notice";

interface Props {
  viewer: Viewer;
  location: HubLocation;
  settings: HubSettings;
  /** True when someone at HQ is looking at another location's page. */
  viewingAs: boolean;
  notice?: string;
  error?: string;
}

function docHref(doc: LocationDoc, location: string, viewingAs: boolean, inline: boolean) {
  const params = new URLSearchParams();
  if (viewingAs) params.set("location", location);
  if (inline) params.set("inline", "1");
  const q = params.toString();
  return `/api/locations/files/${encodeURIComponent(doc.id)}${q ? `?${q}` : ""}`;
}

function docType(doc: LocationDoc) {
  if (doc.mimeType === "application/pdf" || doc.mimeType.startsWith("application/vnd.google-apps.")) return "PDF";
  const ext = doc.name.match(/\.([a-z0-9]+)$/i)?.[1];
  return ext ? ext.toUpperCase() : "File";
}

/** The year-one bar: each phase runs from its date to the next one; the last row marks the end. */
function PhaseBar({ phases, now }: { phases: PlanItem[]; now: string }) {
  if (phases.length < 2) return null;
  const start = phases[0].date;
  const end = phases[phases.length - 1].date;
  const span = Math.max(1, daysBetween(start, end));
  const pos = (d: string) => Math.min(100, Math.max(0, (daysBetween(start, d) / span) * 100));
  const segments = phases.slice(0, -1).map((p, i) => ({ ...p, from: pos(p.date), to: pos(phases[i + 1].date), until: phases[i + 1].date }));
  const nowPos = pos(now);
  const showNow = now >= start && now <= end;
  return (
    <div className="phase-bar">
      <div className="phase-track" role="img" aria-label={segments.map((s) => `${s.label}: ${formatPlanDate(s.date)} to ${formatPlanDate(s.until)}`).join(". ")}>
        {segments.map((s) => (
          <span
            key={s.date}
            className={`phase-seg${now >= s.date && now < s.until ? " current" : now >= s.until ? " past" : ""}`}
            style={{ left: `${s.from}%`, width: `${s.to - s.from}%` }}
          />
        ))}
        {showNow && <span className="phase-now" style={{ left: `${nowPos}%` }} />}
      </div>
      <ol className="phase-labels">
        {segments.map((s) => (
          <li key={s.date} style={{ flexGrow: Math.max(1, s.to - s.from) }}>
            <strong>{s.label}</strong>
            <span>{formatPlanDate(s.date, "short")}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export async function LocationOverview({ viewer, location, settings, viewingAs, notice, error }: Props) {
  const admin = can(viewer, "hq");
  const money = can(viewer, "money");
  const href = (path: string) => (viewingAs ? withLocation(path, location.name) : path);
  const now = today();
  const month = currentMonth();
  const upcoming = nextMonth(month);
  const name = location.displayName || location.name;
  const plan = planFor(settings, location.name);
  const people = peopleAt(settings, location.name);
  const nextScripts = scriptsFor(settings, location.name, upcoming);

  const [records, docs, clips] = await Promise.all([
    getRecordsOrEmpty(),
    money && docsEnabled()
      ? listDocs(location.name).catch((error) => {
          console.error("Location documents unavailable:", error);
          return null;
        })
      : Promise.resolve([] as LocationDoc[]),
    uploadsEnabled()
      ? loadClips(settings, location.name, month).catch((error) => {
          console.error("Clips unavailable:", error);
          return null;
        })
      : Promise.resolve(null),
  ]);

  const monthScripts = clips?.scripts ?? scriptsFor(settings, location.name, month);
  const withClips = clips ? monthScripts.filter((s) => (clips.uploads[s.id] ?? []).length > 0).length : 0;
  const reshoots = clips ? Object.values(clips.uploads).flat().filter((u) => u.review === "reshoot").length : 0;

  const launchIn = location.launchDate ? daysBetween(now, location.launchDate) : null;
  const pinned = docs?.find((d) => d.pinned) ?? docs?.[0] ?? null;
  const otherDocs = (docs ?? []).filter((d) => d !== pinned);
  const comingUp = plan.milestones.filter((m) => m.date >= now).slice(0, 4);
  const recentlyDone = comingUp.length ? [] : plan.milestones.slice(-3);
  const videosHref = href("/videos");
  const news = newsFor(settings, location).slice(0, 3);
  const ready = records.videos.filter((v) => v.location.toLowerCase() === location.name.toLowerCase() && v.stage === "Ready" && v.file);
  const requests = records.requests.filter((r) => r.location.toLowerCase() === location.name.toLowerCase() && r.status !== "Done" && r.status !== "Declined");

  return (
    <div className="wrap overview">
      {viewingAs && (
        <p className="view-as-bar">
          You&rsquo;re seeing this page the way people at {name} see it.{" "}
          <Link href={locationHref(location.name)}>Back to the location settings</Link>
        </p>
      )}

      <Notice notice={notice} error={error} />

      <header className="overview-head">
        <div>
          <p className="overview-eyebrow">
            {location.status === "Pre-launch" ? "Getting ready to launch" : location.status === "Archived" ? "Archived location" : "Your location"}
            {location.territory ? ` · ${location.territory}` : ""}
          </p>
          <h1>Hi, Zinga&rsquo;s of {name}.</h1>
          <p className="overview-lede">{money ? "Your marketing plan, this month" : "This month"}&rsquo;s videos, and everything HQ has made for your territory.</p>
        </div>
        {launchIn !== null && (
          <div className="launch-tile">
            {launchIn > 0 ? (
              <>
                <strong>{launchIn}</strong>
                <span>{launchIn === 1 ? "day" : "days"} to launch</span>
                <em>{formatPlanDate(location.launchDate)}</em>
              </>
            ) : launchIn === 0 ? (
              <>
                <strong>Today</strong>
                <span>is launch day</span>
              </>
            ) : (
              <>
                <strong>Day {-launchIn + 1}</strong>
                <span>since launch</span>
                <em>Opened {formatPlanDate(location.launchDate)}</em>
              </>
            )}
          </div>
        )}
      </header>

      {money && plan.stats.length > 0 && (
        <ul className="stat-row">
          {plan.stats.slice(0, 4).map((s) => (
            <li key={s.label}>
              <span className="stat-label">{s.label}</span>
              <strong>{s.value}</strong>
              {s.note ? <span className="stat-note">{s.note}</span> : null}
            </li>
          ))}
        </ul>
      )}

      <div className="overview-grid">
        <div className="overview-main">
          {ready.length > 0 && (
            <section className="ov-card" aria-labelledby="ready-heading">
              <h2 id="ready-heading">Ready to post</h2>
              <FinishedVideos videos={ready} back="/" canPost={!viewingAs && can(viewer, "work")} />
            </section>
          )}

          {money && (
          <section className="ov-card plan-card" aria-labelledby="plan-heading">
            <h2 id="plan-heading">Your marketing plan</h2>
            {docs === null ? (
              <p className="muted">Your documents can&rsquo;t be loaded right now. Try again in a few minutes.</p>
            ) : pinned ? (
              <>
                <div className="plan-doc">
                  <span className="doc-icon" aria-hidden="true">
                    {docType(pinned)}
                  </span>
                  <div>
                    <h3>{pinned.name.replace(/\.[a-z0-9]+$/i, "")}</h3>
                    <p className="muted">
                      Updated {formatDate(pinned.modifiedTime)}
                      {pinned.size ? ` · ${formatBytes(pinned.size)}` : ""}
                    </p>
                  </div>
                  <div className="plan-actions">
                    <a className="button gold" href={docHref(pinned, location.name, viewingAs, true)} target="_blank" rel="noreferrer">
                      Open the plan
                    </a>
                    <a className="button secondary" href={docHref(pinned, location.name, viewingAs, false)}>
                      Download
                    </a>
                  </div>
                </div>
                {otherDocs.length > 0 && (
                  <ul className="doc-list">
                    {otherDocs.map((d) => (
                      <li key={d.id}>
                        <a href={docHref(d, location.name, viewingAs, true)} target="_blank" rel="noreferrer">
                          {d.name}
                        </a>
                        <span className="muted">
                          {docType(d)} · {formatDate(d.modifiedTime)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="muted">
                {admin ? (
                  <>
                    No documents yet. Upload the year-one plan on <Link href={locationHref(location.name)}>the location&rsquo;s settings page</Link>.
                  </>
                ) : (
                  "HQ is putting your year-one marketing plan together. It will show up here as soon as it's ready."
                )}
              </p>
            )}
          </section>
          )}

          {money && <FundGlance location={location} records={records} href={href("/fund")} />}

          <section className="ov-card" aria-labelledby="videos-heading">
            <div className="section-head">
              <h2 id="videos-heading">Videos for {monthLabel(month)}</h2>
              <Link href={videosHref}>Scripts and uploads</Link>
            </div>
            {monthScripts.length === 0 ? (
              <p className="muted">No scripts for this month yet. HQ posts them at the start of each month.</p>
            ) : (
              <>
                <div className="video-progress">
                  <progress max={monthScripts.length} value={withClips}>
                    {withClips} of {monthScripts.length}
                  </progress>
                  <p>
                    <strong>
                      {withClips} of {monthScripts.length}
                    </strong>{" "}
                    {monthScripts.length === 1 ? "script has" : "scripts have"} clips uploaded.
                    {reshoots > 0 ? ` HQ asked for ${reshoots === 1 ? "a reshoot" : `${reshoots} reshoots`}.` : ""}
                  </p>
                </div>
                <ul className="film-list">
                  {monthScripts.map((s) => {
                    const count = clips?.uploads[s.id]?.length ?? 0;
                    return (
                      <li key={s.id}>
                        <Link href={`${videosHref}${videosHref.includes("?") ? "&" : "?"}month=${month}#${s.id}`}>
                          {s.title}
                          <span>{count ? `${count} ${count === 1 ? "clip" : "clips"}` : "No clips yet"}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
            {nextScripts.length > 0 && (
              <p className="next-month">
                <span className="side-badge">New</span> {nextScripts.length} {nextScripts.length === 1 ? "script" : "scripts"} for {monthLabel(upcoming)} are
                ready.{" "}
                <Link href={`${videosHref}${videosHref.includes("?") ? "&" : "?"}month=${upcoming}`}>Read ahead</Link>
              </p>
            )}
          </section>

          {(plan.phases.length > 1 || plan.milestones.length > 0) && (
            <section className="ov-card" aria-labelledby="year-heading">
              <h2 id="year-heading">Your year one</h2>
              <PhaseBar phases={plan.phases} now={now} />
              {(comingUp.length > 0 || recentlyDone.length > 0) && (
                <>
                  <h3 className="ov-sub">{comingUp.length ? "Coming up" : "Recent milestones"}</h3>
                  <ul className="milestones">
                    {(comingUp.length ? comingUp : recentlyDone).map((m) => (
                      <li key={`${m.date}-${m.label}`}>
                        <time dateTime={m.date}>{formatPlanDate(m.date, "short")}</time>
                        <span>{m.label}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </div>

        <aside className="overview-aside">
          {people.length > 0 && (
            <section className="aside-block" aria-labelledby="people-heading">
              <h2 id="people-heading">Who has access</h2>
              <ul className="people">
                {people.map((p) => (
                  <li key={p.email}>
                    <span className="avatar" aria-hidden="true">
                      {(p.name || p.email).slice(0, 1).toUpperCase()}
                    </span>
                    <span>
                      <strong>{p.name || p.email}</strong>
                      <span className="muted">{p.position || (can(p, "allLocations") ? "HQ" : "Team")}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="muted small">Need to add someone? Email the marketing team.</p>
            </section>
          )}

          <News items={news} read={news.filter((a) => hasRead(records.reads, a.id, viewer)).map((a) => a.id)} canMark={!viewingAs && !can(viewer, "allLocations")} />

          <section className="aside-block" aria-labelledby="asks-heading">
            <h2 id="asks-heading">Your questions and requests</h2>
            {requests.length > 0 ? (
              <ul className="plain-list">
                {requests.slice(0, 4).map((r) => (
                  <li key={r.id}>
                    {r.title} <span className="pill">{r.status}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted small">Have a question, or need a wrap, a sign, an ad or a design? Ask here and the marketing team picks it up.</p>
            )}
            <Link href={href("/requests")}>{requests.length ? "See all requests" : "Ask the marketing team"}</Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
