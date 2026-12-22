import type { Metadata } from "next";
import Link from "next/link";
import { ScriptCopy } from "@/components/ScriptCopy";
import { UploadPanel } from "@/components/UploadPanel";
import { config, isDemo } from "@/lib/config";
import { categories, getIndex } from "@/lib/drive";
import { currentMonth, isMonth, monthFolderName, monthLabel } from "@/lib/months";
import { requireViewer } from "@/lib/session";
import { getSettings, getSettingsForAdmin } from "@/lib/settings";
import { findLocation, monthsFor, scriptsFor } from "@/lib/locations";
import { loadClips, locationsOf, pickLocation } from "@/lib/social";
import type { Upload } from "@/lib/types";
import { driveFolderLink, uploadsEnabled, type UploadFolders } from "@/lib/uploads";

export const metadata: Metadata = { title: "Videos" };

type Props = { searchParams: Promise<{ month?: string; location?: string }> };

export default async function VideosPage({ searchParams }: Props) {
  const viewer = await requireViewer();
  const admin = viewer.role === "admin";
  const [params, settings, index] = await Promise.all([searchParams, admin ? getSettingsForAdmin() : getSettings(), getIndex()]);

  const thisMonth = currentMonth();
  const month = isMonth(params.month) ? params.month : thisMonth;
  const location = pickLocation(viewer, settings, params.location);
  const months = location ? monthsFor(settings, location) : [thisMonth];
  let scripts = location ? scriptsFor(settings, location, month) : [];
  const place = findLocation(settings, location);
  const locations = locationsOf(settings);
  const readyToPost = categories(index).find((f) => /social/i.test(f.name));

  // Make sure this month's folders exist in Drive, then load what's been uploaded so far.
  let folders: UploadFolders | null = null;
  let uploads: Record<string, Upload[]> = {};
  let uploadProblem: string | null = null;
  if (!uploadsEnabled()) {
    uploadProblem = admin
      ? "Uploads need a Shared Drive to save into. Set HUB_UPLOADS_FOLDER_ID (README → Video uploads and reviews)."
      : "Uploads aren't turned on yet.";
  } else if (!location) {
    uploadProblem = admin
      ? "No locations yet. Add one under HQ → Locations, and each location gets its own upload folder."
      : "Your account isn't linked to a location yet, so there's nowhere to save uploads. Ask the marketing team to add you to your location.";
  } else if (scripts.length) {
    try {
      ({ scripts, folders, uploads } = await loadClips(settings, location, month));
    } catch (error) {
      console.error("Social uploads unavailable:", error);
      uploadProblem = `Google Drive isn't responding for uploads right now. Try again in a few minutes.${
        admin && error instanceof Error ? ` (${error.message.slice(0, 200)})` : ""
      }`;
    }
  }

  const monthHref = (m: string) => `/videos?month=${m}${admin && location ? `&location=${encodeURIComponent(location)}` : ""}`;
  const folderLink = folders ? driveFolderLink(folders.monthFolderId) : null;

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>{place && !admin ? `Videos for Zinga's of ${place.displayName || place.name}` : place ? `Videos: ${place.displayName || place.name}` : "Videos"}</h1>
        <p>
          Each month HQ writes video scripts for your location: what to say, and how to film it. Next month&rsquo;s scripts show up here as soon as
          they&rsquo;re posted. Shoot them on your phone and upload your clips under each script; HQ reviews them every month.
          {readyToPost ? (
            <>
              {" "}
              Ready-to-post graphics are in <Link href={`/library/${readyToPost.id}`}>the library</Link>.
            </>
          ) : null}
        </p>
      </div>

      <div className="toolbar social-toolbar">
        <nav className="filters" aria-label="Month">
          {months.map((m) => (
            <Link key={m} href={monthHref(m)} className="filter" aria-current={m === month ? "true" : undefined}>
              {monthLabel(m)}
              {m > thisMonth ? <span className="side-badge">New</span> : null}
            </Link>
          ))}
        </nav>
        {admin && locations.length > 0 && (
          <form action="/videos" className="location-picker">
            <input type="hidden" name="month" value={month} />
            <label htmlFor="location">Location</label>
            <select id="location" name="location" defaultValue={location ?? ""}>
              {locations.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
            <button type="submit" className="button secondary">
              Show
            </button>
          </form>
        )}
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
          {!admin && !isDemo && config.shareUploadFolders ? ". It's also under Shared with me in your Google Drive." : "."}
        </p>
      )}

      {scripts.length === 0 ? (
        <div className="empty">
          <h2>No scripts for {monthLabel(month)} yet</h2>
          <p>
            {admin ? (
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
                />
              </div>
              {folders && location ? (
                <UploadPanel
                  key={`${location}-${month}-${script.id}`}
                  month={month}
                  scriptId={script.id}
                  scriptTitle={script.title}
                  location={location}
                  initialFiles={uploads[script.id] ?? []}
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
