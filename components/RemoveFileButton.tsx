"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Moves an uploaded file to the trash after asking. */
export function RemoveFileButton({ url, name }: { url: string; name: string }) {
  const router = useRouter();
  const [problem, setProblem] = useState("");
  return (
    <>
      <button
        type="button"
        className="link-button danger"
        aria-label={`Remove ${name}`}
        onClick={async () => {
          if (!window.confirm(`Remove ${name}? It goes to the trash in Google Drive.`)) return;
          const res = await fetch(url, { method: "DELETE" }).catch(() => null);
          if (res?.ok) router.refresh();
          else setProblem((await res?.json().catch(() => null))?.error ?? "Couldn't remove it. Try again.");
        }}
      >
        Remove
      </button>
      {problem && (
        <span className="upload-error" role="alert">
          {problem}
        </span>
      )}
    </>
  );
}
