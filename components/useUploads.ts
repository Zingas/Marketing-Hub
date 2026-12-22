"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MAX_BYTES, isMedia, uploadFile } from "@/lib/chunked-upload";

export interface QueueItem<T> {
  key: string;
  file: File;
  sent: number;
  /** "looking": being checked before it uploads. "held": the check found something, and the person decides. */
  status: "looking" | "held" | "waiting" | "uploading" | "done" | "failed";
  problems: string[];
  error?: string;
  details: T;
}

interface Options<T> {
  /** Where to ask for an upload, and what to send with the file's name, size and type. */
  endpoint: string;
  body: (details: T) => Record<string, unknown>;
  /** Looks at a file on this device first. Returns anything worth saying about it. */
  check?: (file: File, details: T) => Promise<string[]>;
  onUploaded: () => Promise<unknown>;
}

/** Uploads files one at a time, with a look at each one first. */
export function useUploads<T>({ endpoint, body, check, onUploaded }: Options<T>) {
  const [queue, setQueue] = useState<QueueItem<T>[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const busy = useRef(false);
  const looking = useRef(false);
  const options = useRef({ endpoint, body, check, onUploaded });
  options.current = { endpoint, body, check, onUploaded };

  const update = useCallback((key: string, patch: Partial<QueueItem<T>>) => setQueue((q) => q.map((item) => (item.key === key ? { ...item, ...patch } : item))), []);

  useEffect(() => {
    const next = queue.find((item) => item.status === "looking");
    if (!next || looking.current) return;
    looking.current = true;
    (async () => {
      const problems = (await options.current.check?.(next.file, next.details).catch(() => [])) ?? [];
      looking.current = false;
      update(next.key, { problems, status: problems.length ? "held" : "waiting" });
    })();
  }, [queue, update]);

  useEffect(() => {
    const next = queue.find((item) => item.status === "waiting");
    if (!next || busy.current) return;
    busy.current = true;
    update(next.key, { status: "uploading", sent: 0 });
    (async () => {
      try {
        const res = await fetch(options.current.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...options.current.body(next.details), name: next.file.name, size: next.file.size, type: next.file.type }),
        });
        const start = await res.json();
        if (!res.ok) throw new Error(start.error ?? "Couldn't start the upload.");
        await uploadFile(next.file, start, (sent) => update(next.key, { sent }));
        await options.current.onUploaded();
        update(next.key, { status: "done", sent: next.file.size });
      } catch (error) {
        update(next.key, { status: "failed", error: error instanceof Error ? error.message : "Upload failed." });
      } finally {
        busy.current = false;
        setQueue((q) => [...q]); // nudge the effect to pick up the next file
      }
    })();
  }, [queue, update]);

  // Warn before leaving the page mid-upload.
  const uploading = queue.some((item) => item.status !== "done" && item.status !== "failed" && item.status !== "held");
  useEffect(() => {
    if (!uploading) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [uploading]);

  const add = (list: FileList | null, details: T) => {
    if (!list?.length) return;
    const all = Array.from(list);
    const ok = all.filter((f) => isMedia(f) && f.size > 0 && f.size <= MAX_BYTES);
    const skipped = all.filter((f) => !ok.includes(f));
    setNotice(skipped.length ? `Skipped ${skipped.map((f) => f.name).join(", ")}: only videos and photos up to 10 GB can be uploaded.` : null);
    const stamp = Date.now();
    const items = ok.map<QueueItem<T>>((file, i) => ({ key: `${stamp}-${i}-${file.name}`, file, sent: 0, status: options.current.check ? "looking" : "waiting", problems: [], details }));
    setQueue((q) => [...q.filter((item) => item.status !== "done"), ...items]);
  };

  return {
    queue,
    notice,
    setNotice,
    uploading,
    add,
    /** Tries a failed file again, or sends one the check held back. */
    send: (key: string) => update(key, { status: "waiting", error: undefined, sent: 0 }),
    leaveOut: (key: string) => setQueue((q) => q.filter((item) => item.key !== key)),
  };
}
