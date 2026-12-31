"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { MAX_BYTES, uploadFile } from "@/lib/chunked-upload";

/** HQ uploads into a location's private documents, or onto its shelf of logo, wrap, sign and card files. */
export function DocUploader({ location, shelf = false }: { location: string; shelf?: boolean }) {
  const router = useRouter();
  const inputId = useId();
  const [status, setStatus] = useState<{ name: string; pct: number } | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);

  async function send(list: FileList | null) {
    const files = Array.from(list ?? []).filter((f) => f.size > 0 && f.size <= MAX_BYTES);
    if (!files.length || status) return;
    setMessage(null);
    let done = 0;
    for (const file of files) {
      setStatus({ name: file.name, pct: 0 });
      try {
        const res = await fetch("/api/admin/docs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ location, name: file.name, size: file.size, type: file.type, shelf: shelf ? "shelf" : "docs" }),
        });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? "Couldn't start the upload.");
        await uploadFile(file, body, (sent) => setStatus({ name: file.name, pct: Math.round((sent / file.size) * 100) }));
        done++;
      } catch (error) {
        setMessage({ text: `${file.name}: ${error instanceof Error ? error.message : "upload failed."}`, error: true });
        break;
      }
    }
    setStatus(null);
    if (done) {
      setMessage((m) => m ?? { text: done === 1 ? "Uploaded." : `Uploaded ${done} files.`, error: false });
      router.refresh();
    }
  }

  return (
    <div
      className={`dropzone doc-drop${dragging ? " dragging" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        send(e.dataTransfer.files);
      }}
    >
      <input
        id={inputId}
        type="file"
        multiple
        className="visually-hidden"
        disabled={Boolean(status)}
        onChange={(e) => {
          send(e.target.files);
          e.target.value = "";
        }}
      />
      <label htmlFor={inputId} className="button secondary">
        {shelf ? "Add logo, sign, wrap or card files" : "Upload documents"}
      </label>
      <p aria-live="polite">
        {status ? (
          <>
            Uploading {status.name}: {status.pct}%
          </>
        ) : message ? (
          <span className={message.error ? "upload-error" : undefined}>{message.text}</span>
        ) : (
          <>
            <span className="drop-hint">or drag files here. </span>{shelf ? "Everyone at this location can download them." : "PDFs and other files. Only HQ and this location\u2019s owners can open them."}
          </>
        )}
      </p>
    </div>
  );
}
