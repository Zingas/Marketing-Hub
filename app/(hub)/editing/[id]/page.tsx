import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipMedia, clipSrc } from "@/components/ClipMedia";
import { CutUploader } from "@/components/CutUploader";
import { videoSrc } from "@/components/FinishedVideos";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { formatBytes } from "@/lib/assets";
import { formatPlanDate } from "@/lib/dates";
import { findLocation } from "@/lib/locations";
import { monthLabel } from "@/lib/months";
import { can } from "@/lib/permissions";
import { getRecords } from "@/lib/records";
import { requirePermission } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import type { Upload } from "@/lib/types";
import { canPlay, listJobs, uploadsEnabled } from "@/lib/uploads";
import { approvedClips, STAGES } from "@/lib/videos";
import { saveVideoAction, startEditingAction } from "../actions";

export const metadata: Metadata = { title: "Edit a video" };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string; error?: string }> };

export default async function EditingVideoPage({ params, searchParams }: Props) {
  const viewer = await requirePermission("editing");
  const [{ id }, query, settings, records] = await Promise.all([params, searchParams, getSettings(), getRecords()]);
  const video = records.videos.find((v) => v.id === decodeURIComponent(id));
  if (!video) notFound();
  const review = can(viewer, "review");
  const place = findLocation(settings, video.location);
  const name = place?.displayName ?? video.location;
  const trouble = (what: string) => (error: unknown) => {
    console.error(`${what} unavailable:`, error);
    return null;
  };
  const [found, jobs] = uploadsEnabled()
    ? await Promise.all([approvedClips(settings, video).catch(trouble("Approved clips")), listJobs(video.location).catch(trouble("Job photos"))])
    : [null, null];
  const extras = (jobs ?? []).filter((j) => j.review === "approved").slice(0, 24);
  const editors = settings.users.filter((u) => can(u, "editing")).map((u) => u.name || u.email);

  return (
    <div className="wrap">
      <nav aria-label="Breadcrumb" className="crumbs-nav">
        <ol className="crumbs">
          <li>
            <Link href="/editing">Editing board</Link>
          </li>
          <li aria-current="page">{video.title}</li>
        </ol>
      </nav>
      <div className="page-head">
        <h1>
          {video.title} <span className={`pill ${video.stage === "Ready" || video.stage === "Posted" ? "open" : "gold"}`}>{video.stage}</span>
        </h1>
        <p>
          {name}, {monthLabel(video.month)}
          {video.owner ? `. ${video.owner} has it` : ""}
          {video.due ? `. Due ${formatPlanDate(video.due)}` : ""}
          {video.stage === "Posted" ? `. Posted ${formatPlanDate(video.postedOn)}${video.postedBy ? ` by ${video.postedBy}` : ""}` : ""}.
        </p>
      </div>
      <Notice notice={query.notice} error={query.error} />

      {video.stage === "Approved" && !review && (
        <form action={startEditingAction} className="start-editing">
          <input type="hidden" name="id" value={video.id} />
          <button type="submit" className="button gold">
            Start on this one
          </button>
        </form>
      )}

      <div className="admin-grid">
        <div className="admin-main">
          <section className="ov-card" aria-labelledby="cut-heading">
            <h2 id="cut-heading">Finished video</h2>
            {video.file ? (
              <div className="finished">
                <ClipMedia file={{ id: video.file, name: video.fileName, mimeType: "video/mp4" }} playable={canPlay({ id: video.file })} src={videoSrc(video.id)} eager />
                <div className="finished-info">
                  <strong>{video.fileName}</strong>
                  {canPlay({ id: video.file }) && <a href={`${videoSrc(video.id)}?download=1`}>Download it</a>}
                  {!review && video.stage === "Editing" && <p className="muted small">HQ will look at it, then send it to the location.</p>}
                </div>
              </div>
            ) : (
              <p className="muted">Nothing uploaded yet.</p>
            )}
            {video.stage !== "Posted" && <CutUploader id={video.id} replacing={Boolean(video.file)} ready={video.stage === "Ready"} />}
          </section>

          <section className="ov-card" aria-labelledby="clips-heading">
            <h2 id="clips-heading">Approved clips</h2>
            {found === null ? (
              <p className="muted">The clips can&rsquo;t be loaded right now. Try again in a few minutes.</p>
            ) : found.clips.length === 0 ? (
              <p className="muted">No approved clips here. They may have been moved or cleared in Video reviews.</p>
            ) : (
              <Clips files={found.clips} />
            )}
          </section>

          {extras.length > 0 && (
            <section className="ov-card" aria-labelledby="extras-heading">
              <h2 id="extras-heading">Job photos and B-roll from {name}</h2>
              <p className="muted small">HQ picked these. The homeowner said yes to each one.</p>
              <Clips files={extras} />
            </section>
          )}
        </div>

        <aside className="admin-aside">
          {review ? (
            <section className="ov-card" aria-labelledby="manage-heading">
              <h2 id="manage-heading">Stage and caption</h2>
              <SaveForm action={saveVideoAction} key={video.ref} guard>
                <input type="hidden" name="id" value={video.id} />
                <input type="hidden" name="ref" value={video.ref} />
                <div className="field">
                  <label htmlFor="v-stage">Stage</label>
                  <select id="v-stage" name="stage" defaultValue={video.stage}>
                    {STAGES.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                  <p className="hint">Ready puts the finished video on {name}&rsquo;s page.</p>
                </div>
                <div className="field">
                  <label htmlFor="v-owner">Who has it</label>
                  <input id="v-owner" name="owner" list="v-editors" defaultValue={video.owner} maxLength={80} autoComplete="off" />
                  <datalist id="v-editors">
                    {editors.map((e) => (
                      <option key={e} value={e} />
                    ))}
                  </datalist>
                </div>
                <div className="field">
                  <label htmlFor="v-due">Due</label>
                  <input id="v-due" name="due" type="date" defaultValue={video.due} />
                </div>
                <div className="field">
                  <label htmlFor="v-caption">Caption for the post</label>
                  <textarea id="v-caption" name="caption" rows={6} maxLength={2200} defaultValue={video.caption} />
                </div>
                <div className="field">
                  <label htmlFor="v-note">Note for the editor</label>
                  <textarea id="v-note" name="note" rows={3} maxLength={1000} defaultValue={video.note} />
                </div>
                <button type="submit" className="button">
                  Save
                </button>
              </SaveForm>
            </section>
          ) : (
            video.note && (
              <section className="ov-card">
                <h2>Note from HQ</h2>
                <p className="caption">{video.note}</p>
              </section>
            )
          )}
          {found?.script && (
            <section className="ov-card" aria-labelledby="script-heading">
              <h2 id="script-heading">The script</h2>
              {found.script.length && <p className="script-length">{found.script.length}</p>}
              <div className="script-text">
                {found.script.script.split(/\n+/).map((l, i) => (
                  <p key={i}>{l}</p>
                ))}
              </div>
              {found.script.notes.length > 0 && (
                <ul className="shot-list">
                  {found.script.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}

function Clips({ files }: { files: Upload[] }) {
  return (
    <ul className="clip-grid">
      {files.map((f) => (
        <li key={f.id} className="clip">
          <ClipMedia file={f} playable={canPlay(f)} />
          <div className="clip-info">
            <strong>{f.name}</strong>
            <span className="muted small">
              {[f.job ? `${f.job.product}, ${f.job.moment.toLowerCase()}` : f.clip === "talking" ? "Talking head" : f.clip === "broll" ? "B-roll" : null, formatBytes(f.size)].filter(Boolean).join(", ")}
            </span>
            {f.reviewNote && <span className="review-note">{f.reviewNote}</span>}
            {canPlay(f) && <a href={`${clipSrc(f.id)}?download=1`}>Download</a>}
          </div>
        </li>
      ))}
    </ul>
  );
}
