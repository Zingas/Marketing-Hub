"use client";

import type { QueueItem } from "./useUploads";

interface Props {
  queue: QueueItem<unknown>[];
  label: string;
  notice: string | null;
  send: (key: string) => void;
  leaveOut: (key: string) => void;
}

/** The files on their way up, and any the check wants the person to look at. */
export function UploadQueue({ queue, label, notice, send, leaveOut }: Props) {
  return (
    <>
      {queue.length > 0 && (
        <ul className="upload-queue" aria-label={label}>
          {queue.map((item) => {
            const pct = Math.round((item.sent / item.file.size) * 100);
            return (
              <li key={item.key} className={`upload-item ${item.status}`}>
                <div className="upload-row">
                  <span className="upload-name">{item.file.name}</span>
                  <span className="upload-status" aria-live="polite">
                    {item.status === "looking" && "Checking the clip"}
                    {item.status === "held" && "Take a look first"}
                    {item.status === "waiting" && "Waiting"}
                    {item.status === "uploading" && `${pct}%`}
                    {item.status === "done" && "Uploaded"}
                    {item.status === "failed" && (
                      <button type="button" className="link-button" onClick={() => send(item.key)}>
                        Try again
                      </button>
                    )}
                  </span>
                </div>
                {item.status === "held" ? (
                  <div className="clip-check">
                    <ul>
                      {item.problems.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                    <div className="review-buttons">
                      <button type="button" className="button small" onClick={() => leaveOut(item.key)}>
                        Leave it out
                      </button>
                      <button type="button" className="button secondary small" onClick={() => send(item.key)}>
                        Upload it anyway
                      </button>
                    </div>
                  </div>
                ) : item.status === "failed" ? (
                  <p className="upload-error">{item.error}</p>
                ) : (
                  <progress max={item.file.size} value={item.status === "looking" ? undefined : item.sent}>
                    {pct}%
                  </progress>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {notice && (
        <p className="upload-notice" role="status">
          {notice}
        </p>
      )}
    </>
  );
}
