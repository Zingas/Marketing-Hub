"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { MAX_BYTES, uploadFile } from "@/lib/chunked-upload";

/** Uploads the finished cut of one video. */
export function CutUploader({ id, replacing, ready }: { id: string; replacing: boolean; ready: boolean }) {
  const router = useRouter();
  const inputId = useId();
  const [pct, setPct] = useState<number | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const url = `/api/videos/${encodeURIComponent(id)}/cut`;

  async function send(file: File | undefined) {
    if (!file || pct !== null) return;
    if (ready && !window.confirm("The location can already see this video. Uploading a new cut takes it back until HQ marks it ready again. Carry on?")) return;
    if (file.size > MAX_BYTES) return setMessage({ text: "That file is over 10 GB.", error: true });
    setMessage(null);
    setPct(0);
    try {
      const start = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, size: file.size, type: file.type }) });
      const body = await start.json();
      if (!start.ok) throw new Error(body.error ?? "Couldn't start the upload.");
      await uploadFile(file, body, (sent) => setPct(Math.round((sent / file.size) * 100)));
      const done = await fetch(url, { method: "PUT" });
      if (!done.ok) throw new Error((await done.json()).error ?? "The upload didn't finish.");
      setMessage({ text: "Uploaded. HQ can see it now.", error: false });
      router.refresh();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "The upload failed. Try again.", error: true });
    } finally {
      setPct(null);
    }
  }

  return (
    <div className="cut-uploader">
      <input
        id={inputId}
        type="file"
        accept="video/*"
        className="visually-hidden"
        disabled={pct !== null}
        onChange={(e) => {
          send(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <label htmlFor={inputId} className={`button ${replacing ? "secondary" : "gold"}`}>
        {replacing ? "Upload a new cut" : "Upload the finished video"}
      </label>
      <p aria-live="polite" className={message?.error ? "upload-error" : "muted small"}>
        {pct !== null ? `Uploading: ${pct}%` : (message?.text ?? "MP4 or MOV, upright, up to 10 GB.")}
      </p>
    </div>
  );
}
