"use client";

import { useCallback, useId, useState } from "react";
import { formatBytes, formatDate } from "@/lib/assets";
import { clipProblems } from "@/lib/clip-check";
import type { ClipKind, Upload } from "@/lib/types";
import { ClipMedia } from "./ClipMedia";
import { inspectClip } from "./inspect-clip";
import { UploadQueue } from "./UploadQueue";
import { useUploads } from "./useUploads";

export type PanelFile = Upload & { playable: boolean };

interface Props {
  month: string;
  scriptId: string;
  scriptTitle: string;
  /** e.g. "30 seconds", to compare a clip with. */
  scriptLength: string;
  location: string;
  initialFiles: PanelFile[];
  /** False for people who can look but not upload. */
  canUpload: boolean;
}

const KINDS: { kind: ClipKind; label: string; help: string }[] = [
  { kind: "talking", label: "Talking head", help: "You, saying the script" },
  { kind: "broll", label: "B-roll", help: "The job, close-ups, hands at work" },
];

const isVideo = (file: File) => file.type.startsWith("video/") || /\.(mp4|mov|m4v|avi|webm|mkv|3gp|mts)$/i.test(file.name);

export function UploadPanel({ month, scriptId, scriptTitle, scriptLength, location, initialFiles, canUpload }: Props) {
  const [files, setFiles] = useState(initialFiles);
  const [dragging, setDragging] = useState<ClipKind | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const id = useId();
  const params = new URLSearchParams({ month, script: scriptId, location }).toString();

  const refresh = useCallback(async () => {
    const res = await fetch(`/api/social/uploads?${params}`, { cache: "no-store" });
    if (res.ok) setFiles((await res.json()).files);
  }, [params]);

  const { queue, notice, setNotice, add, send, leaveOut } = useUploads<ClipKind>({
    endpoint: "/api/social/uploads",
    body: (clip) => ({ month, script: scriptId, location, clip }),
    check: async (file, clip) => {
      const facts = isVideo(file) ? await inspectClip(file, clip === "talking") : null;
      return facts ? clipProblems(facts, clip, scriptLength) : [];
    },
    onUploaded: refresh,
  });

  const remove = async (file: Upload) => {
    if (!window.confirm(`Remove ${file.name}? It goes to the trash in Google Drive.`)) return;
    const res = await fetch(`/api/social/uploads?${params}&file=${encodeURIComponent(file.id)}`, { method: "DELETE" });
    if (res.ok) {
      setFiles((list) => list.filter((f) => f.id !== file.id));
      setNotice(`Removed ${file.name}.`);
    } else {
      setNotice((await res.json().catch(() => ({}))).error ?? "Couldn't remove that file.");
    }
  };

  const change = async (file: Upload, clip: ClipKind) => {
    setFiles((list) => list.map((f) => (f.id === file.id ? { ...f, clip } : f)));
    const res = await fetch(`/api/social/uploads?${params}&file=${encodeURIComponent(file.id)}&clip=${clip}`, { method: "PATCH" });
    if (!res.ok) {
      setFiles((list) => list.map((f) => (f.id === file.id ? { ...f, clip: file.clip } : f)));
      setNotice((await res.json().catch(() => ({}))).error ?? "Couldn't change that clip. Try again.");
    }
  };

  return (
    <div className="upload-panel">
      <h3>
        Your clips <span className="count">{files.length || ""}</span>
      </h3>

      {canUpload && (
        <>
          <div className="kind-drops">
            {KINDS.map(({ kind, label, help }) => (
              <div
                key={kind}
                className={`dropzone${dragging === kind ? " dragging" : ""}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(kind);
                }}
                onDragLeave={() => setDragging(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(null);
                  add(e.dataTransfer.files, kind);
                }}
              >
                <input
                  id={`${id}-${kind}`}
                  type="file"
                  multiple
                  accept="video/*,image/*"
                  className="visually-hidden"
                  onChange={(e) => {
                    add(e.target.files, kind);
                    e.target.value = "";
                  }}
                />
                <label htmlFor={`${id}-${kind}`} className={`button ${kind === "talking" ? "gold" : "secondary"}`}>
                  <span className="visually-hidden">Upload </span>
                  {label}
                </label>
                <p>{help}</p>
              </div>
            ))}
          </div>
          <p className="muted small">
            Tap the kind of clip you&rsquo;re adding.<span className="drop-hint"> You can also drag files onto either box.</span> Add as many takes as you like, up to 10 GB each.
          </p>
        </>
      )}

      <UploadQueue queue={queue} label={`Uploading for ${scriptTitle}`} notice={notice} send={send} leaveOut={leaveOut} />

      {files.length > 0 ? (
        <ul className="uploaded">
          {files.map((f) => (
            <li key={f.id} id={`clip-${f.id}`}>
              <span className="uploaded-name">{f.name}</span>
              <span className="uploaded-meta">{[formatBytes(f.size), formatDate(f.createdTime), f.uploadedBy].filter(Boolean).join(", ")}</span>
              {f.review && (
                <span className={`review-tag ${f.review}`}>
                  {f.review === "approved" ? "Approved by HQ" : "HQ asked for a reshoot"}
                  {f.reviewNote ? <span className="review-note">{f.reviewNote}</span> : null}
                </span>
              )}
              {playing === f.id && <ClipMedia file={f} playable={f.playable} eager />}
              <span className="uploaded-actions">
                <button type="button" className="link-button" aria-expanded={playing === f.id} onClick={() => setPlaying(playing === f.id ? null : f.id)}>
                  {playing === f.id ? "Hide" : f.mimeType.startsWith("image/") ? "Look" : "Play"}
                  <span className="visually-hidden"> {f.name}</span>
                </button>
                {canUpload ? (
                  <>
                    <span className="kind-switch" role="group" aria-label={`Kind of clip: ${f.name}`}>
                      {KINDS.map(({ kind, label }) => (
                        <button key={kind} type="button" aria-pressed={f.clip === kind} onClick={() => f.clip !== kind && change(f, kind)}>
                          {label}
                        </button>
                      ))}
                    </span>
                    <button type="button" className="link-button" onClick={() => remove(f)} aria-label={`Remove ${f.name}`}>
                      Remove
                    </button>
                  </>
                ) : f.clip ? (
                  <span className="muted small">{f.clip === "talking" ? "Talking head" : "B-roll"}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        queue.length === 0 && <p className="muted uploaded-empty">Nothing uploaded for this script yet.</p>
      )}
    </div>
  );
}
