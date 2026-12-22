import { postedAction } from "@/app/(hub)/videos/actions";
import { formatPlanDate } from "@/lib/dates";
import { monthLabel } from "@/lib/months";
import { canPlay } from "@/lib/uploads";
import type { Video } from "@/lib/videos";
import { ClipMedia } from "./ClipMedia";
import { CopyButton } from "./CopyButton";
import { SaveForm } from "./SaveForm";

interface Props {
  videos: Video[];
  /** Where to come back to after marking one as posted. */
  back: string;
  /** False for people who can look but not change anything, and for HQ. */
  canPost: boolean;
}

export const videoSrc = (id: string) => `/api/videos/${encodeURIComponent(id)}/file`;

/** Finished videos on the location's side: watch, copy the caption, download and mark as posted. */
export function FinishedVideos({ videos, back, canPost }: Props) {
  return (
    <ul className="finished-list">
      {videos.map((v) => {
        const playable = canPlay({ id: v.file });
        return (
          <li key={v.ref} className="finished">
            <ClipMedia file={{ id: v.file, name: v.fileName, mimeType: "video/mp4" }} playable={playable} src={videoSrc(v.id)} eager />
            <div className="finished-info">
              <h3>{v.title}</h3>
              <p className="muted small">
                {monthLabel(v.month)}
                {v.stage === "Posted" ? `, posted ${formatPlanDate(v.postedOn)}` : ""}
              </p>
              {v.caption ? (
                <>
                  <p className="caption">{v.caption}</p>
                  <CopyButton text={v.caption} label="Copy caption" className="button secondary small" />
                </>
              ) : null}
              {playable && (
                <a className="button small" href={`${videoSrc(v.id)}?download=1`}>
                  Download the video
                </a>
              )}
              {v.stage === "Posted" && v.postLink ? (
                <a href={v.postLink} target="_blank" rel="noreferrer">
                  See the post
                </a>
              ) : null}
              {v.stage === "Ready" && canPost && (
                <SaveForm action={postedAction} className="posted-form">
                  <input type="hidden" name="id" value={v.id} />
                  <input type="hidden" name="back" value={back} />
                  <label htmlFor={`link-${v.id}`}>Link to the post (optional)</label>
                  <input id={`link-${v.id}`} name="postLink" placeholder="https://" autoComplete="off" />
                  <button type="submit" className="button gold small">
                    Posted it
                  </button>
                </SaveForm>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
