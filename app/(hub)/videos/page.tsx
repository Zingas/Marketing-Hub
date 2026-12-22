import type { Metadata } from "next";
import Link from "next/link";
import { FinishedVideos } from "@/components/FinishedVideos";
import { LocationPicker } from "@/components/LocationPicker";
import { Notice } from "@/components/Notice";
import { ScriptCopy } from "@/components/ScriptCopy";
import { UploadPanel } from "@/components/UploadPanel";
import { config, isDemo } from "@/lib/config";
import { categories } from "@/lib/drive";
import { getLibrary } from "@/lib/library";
import { currentMonth, isMonth, monthFolderName, monthLabel } from "@/lib/months";
import { can } from "@/lib/permissions";
import { getRecordsOrEmpty } from "@/lib/records";
import { requireViewer } from "@/lib/session";
import { getSettings, getSettingsForAdmin } from "@/lib/settings";
import { activeLocations, findLocation, monthsFor, scriptsFor } from "@/lib/locations";
import { loadClips, pickLocation } from "@/lib/social";
import type { Upload } from "@/lib/types";
import { canPlay, driveFolderLink, uploadsEnabled, type UploadFolders } from "@/lib/uploads";
import { isOut } from "@/lib/videos";

export const metadata: Metadata = { title: "Videos" };

type Props = { searchParams: Promise<{ month?: string; location?: string; notice?: string; error?: string }> };

export default async function VideosPage({ searchParams }: Props) {
  const viewer = await requireViewer();
  const across = can(viewer, "allLocations");
  const hq = can(viewer, "hq");
  const [params, settings, index, records] = await Promise.all([
    searchParams,
    across ? getSettingsForAdmin() : getSettings(),
    getLibrary(),
    getRecordsOrEmpty(),
  ]);

  const thisMonth = currentMonth();
  const month = isMonth(params.month) ? params.month : thisMonth;
  const location = pickLocation(viewer, settings, params.location);
  const months = location ? monthsFor(settings, location) : [thisMonth];
  let scripts = location ? scriptsFor(settings, location, month) : [];
  const place = findLocation(settings, location);
  const theirs = Boolean(place) && place!.name.toLowerCase() === viewer.location.toLowerCase();
  const finished = records.videos.filter((v) => v.location.toLowerCase() === (location ?? "").toLowerCase() && isOut(v));
  const ready = finished.filter((v) => v.stage === "Ready");
  const posted = finished.filter((v) => v.stage === "Posted" && v.month === month);
  const readyToPost = categories(index).find((f) => /social/i.test(f.name));

  // Make sure this month's folders exist in Drive, then load what's been uploaded so far.
  let folders: UploadFolders | null = null;
  let uploads: Record<string, Upload[]> = {};
  let uploadProblem: string | null = null;
  if (!uploadsEnabled()) {
    uploadProblem = hq
      ? "Uploads need a Shared Drive to save into. Set HUB_UPLOADS_FOLDER_ID (README → Video uploads and reviews)."
      : "Uploads aren't turned on yet.";
  } else if (!location) {
    uploadProblem = across
      ? "No locations yet. Add one under HQ → Locations, and each location gets its own upload folder."
      : "Your account isn't linked to a location yet, so there's nowhere to save uploads. Ask the marketing team to add you to your location.";
  } else if (scripts.length) {
    try {
      ({ scripts, folders, uploads } = await loadClips(settings, location, month));
    } catch (error) {
      console.error("Social uploads unavailable:", error);
      uploadProblem = `Google Drive isn't responding for uploads right now. Try again in a few minutes.${
        hq && error instanceof Error ? ` (${error.message.slice(0, 200)})` : ""
      }`;
    }
  }

  const monthHref = (m: string) => `/videos?month=${m}${across && location ? `&location=${encodeURIComponent(location)}` : ""}`;
  const folderLink = folders ? driveFolderLink(folders.monthFolderId) : null;

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>{place && theirs && !across ? `Videos for Zinga's of ${place.displayName || place.name}` : place ? `Videos: ${place.displayName || place.name}` : "Videos"}</h1>
        <p>
          Each month HQ writes video scripts for your location: what to say, and how to film it. Next month&rsquo;s scripts show up here as soon as
          they&rsquo;re posted. Shoot them on your phone and upload your clips under each script. HQ reviews them, an editor cuts them, and the finished
          video comes back here for you to post.
          {readyToPost ? (
            <>
              {" "}
              Ready-to-post graphics are in <Link href={`/library/${readyToPost.id}`}>the library</Link>.
            </>
          ) : null}
        </p>
      </div>

      <Notice notice={params.notice} error={params.error} />

      {ready.length > 0 && (
        <section className="ov-card" id="ready" aria-labelledby="ready-heading">
          <h2 id="ready-heading">Ready to post</h2>
          <FinishedVideos videos={ready} back={monthHref(month)} canPost={theirs && can(viewer, "work")} />
        </section>
      )}

      <div className="toolbar social-toolbar">
        <nav className="filters" aria-label="Month">
          {months.map((m) => (
            <Link key={m} href={monthHref(m)} className="filter" aria-current={m === month ? "true" : undefined}>
              {monthLabel(m)}
              {m > thisMonth ? <span className="side-badge">New</span> : null}
            </Link>
          ))}
        </nav>
        {across && <LocationPicker action="/videos" locations={activeLocations(settings)} current={location ?? ""} keep={{ month }} />}
      </div>

      {location && folders && (
        <p className="folder-line">
          Uploads save to Google Drive in <strong>{location}</strong> / <strong>{monthFolderName(month)}</strong>
          {folderLink ? (
            <>
              {" "}
              <a href={folderLink} target="_blank" rel="noreferrer">
                Open the folder
              </a>
            </>
          ) : null}
          {theirs && !isDemo && config.shareUploadFolders ? ". It's also under Shared with me in your Google Drive." : "."}
        </p>
      )}

      {scripts.length === 0 ? (
        <div className="empty">
          <h2>No scripts for {monthLabel(month)} yet</h2>
          <p>
            {hq ? (
              <>
                <Link href={`/admin/scripts/edit?month=${month}${location ? `&location=${encodeURIComponent(location)}` : ""}`}>Write the first one</Link>. It shows up here
                as soon as you publish it.
              </>
            ) : (
              "The marketing team posts new video ideas at the start of each month."
            )}
          </p>
        </div>
      ) : (
        <>
        {folders && (
          <p className="video-summary">
            <strong>
              {scripts.filter((s) => (uploads[s.id] ?? []).length > 0).length} of {scripts.length}
            </strong>{" "}
            {scripts.length === 1 ? "script has" : "scripts have"} clips for {monthLabel(month)}.
          </p>
        )}
        <div className="scripts">
          {scripts.map((script) => (
            <section key={script.id} id={script.id} className="script" aria-labelledby={`${script.id}-title`}>
              <div className="script-copy">
                <ScriptStatus files={uploads[script.id]} ready={Boolean(folders)} />
                <ScriptCopy
                  id={`${script.id}-title`}
                  title={script.title}
                  length={script.length}
                  script={script.script}
                  notes={script.notes}
                  exampleUrl={script.exampleUrl}
                  filmHref={script.script ? `/videos/film?month=${month}&script=${encodeURIComponent(script.id)}${across && location ? `&location=${encodeURIComponent(location)}` : ""}` : undefined}
                />
              </div>
              {folders && location ? (
                <UploadPanel
                  key={`${location}-${month}-${script.id}`}
                  month={month}
                  scriptId={script.id}
                  scriptTitle={script.title}
                  scriptLength={script.length}
                  location={location}
                  initialFiles={(uploads[script.id] ?? []).map((f) => ({ ...f, playable: canPlay(f) }))}
                  canUpload={can(viewer, "work")}
                />
              ) : (
                <div className="upload-panel upload-off">
                  <h3>Your clips</h3>
                  <p className="muted">{uploadProblem}</p>
                </div>
              )}
            </section>
          ))}
        </div>
        </>
      )}

      {posted.length > 0 && (
        <section className="ov-card" aria-labelledby="posted-heading">
          <h2 id="posted-heading">Posted from {monthLabel(month)}</h2>
          <FinishedVideos videos={posted} back={monthHref(month)} canPost={false} />
        </section>
      )}
    </div>
  );
}

function ScriptStatus({ files, ready }: { files: Upload[] | undefined; ready: boolean }) {
  if (!ready) return null;
  const list = files ?? [];
  const reshoot = list.some((f) => f.review === "reshoot");
  const approved = list.length > 0 && list.every((f) => f.review === "approved");
  const [label, tone] = list.length === 0 ? ["To film", "todo"] : reshoot ? ["Reshoot requested", "reshoot"] : approved ? ["Approved", "approved"] : ["Uploaded", "uploaded"];
  return <p className={`script-status ${tone}`}>{label}</p>;
}
