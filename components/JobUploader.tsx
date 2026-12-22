"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { clipProblems } from "@/lib/clip-check";
import { MOMENTS, PRODUCTS } from "@/lib/jobs";
import { inspectClip } from "./inspect-clip";
import { UploadQueue } from "./UploadQueue";
import { useUploads } from "./useUploads";

interface Details {
  product: string;
  town: string;
  moment: string;
}

/** Sends job photos and B-roll without a script. The homeowner's yes comes first. */
export function JobUploader({ location, town }: { location: string; town: string }) {
  const router = useRouter();
  const [details, setDetails] = useState<Details>({ product: "", town, moment: "" });
  const [consent, setConsent] = useState(false);
  const [asked, setAsked] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const { queue, notice, add, send, leaveOut } = useUploads<Details>({
    endpoint: "/api/social/jobs",
    body: (d) => ({ ...d, location, consent: true }),
    check: async (file) => {
      const facts = file.type.startsWith("video/") ? await inspectClip(file, false) : null;
      return facts ? clipProblems(facts, "broll", "") : [];
    },
    onUploaded: async () => router.refresh(),
  });

  const missing = !details.product
    ? "Pick the product first."
    : !details.town.trim()
      ? "Fill in the town first."
      : !details.moment
        ? "Say whether it's before or after first."
        : !consent
          ? "Ask the homeowner, then tick the box."
          : "";

  return (
    <div className="ov-card job-uploader">
      <h2>Send photos and clips</h2>
      <div className="field-row three">
        <div className="field">
          <label htmlFor="job-product">Product</label>
          <select id="job-product" value={details.product} onChange={(e) => setDetails({ ...details, product: e.target.value })}>
            <option value="">Pick one</option>
            {PRODUCTS.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="job-town">Town</label>
          <input id="job-town" value={details.town} maxLength={80} onChange={(e) => setDetails({ ...details, town: e.target.value })} />
        </div>
        <div className="field">
          <label htmlFor="job-moment">Before or after</label>
          <select id="job-moment" value={details.moment} onChange={(e) => setDetails({ ...details, moment: e.target.value })}>
            <option value="">Pick one</option>
            {MOMENTS.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
      </div>
      <label className="choice consent">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>The homeowner said yes to Zinga&rsquo;s using these photos and videos in its marketing.</span>
      </label>
      <input
        ref={input}
        type="file"
        multiple
        accept="video/*,image/*"
        className="visually-hidden"
        tabIndex={-1}
        aria-label="Photos and clips"
        onChange={(e) => {
          add(e.target.files, details);
          e.target.value = "";
          // The next job is another homeowner.
          setConsent(false);
        }}
      />
      <button
        type="button"
        className="button gold"
        onClick={() => {
          setAsked(true);
          if (!missing) input.current?.click();
        }}
      >
        Choose photos and clips
      </button>
      {asked && missing && (
        <p className="form-error" role="alert">
          {missing}
        </p>
      )}
      <p className="hint">Leave the homeowner&rsquo;s name and address out of file names.</p>
      <UploadQueue queue={queue} label="Uploading job photos" notice={notice} send={send} leaveOut={leaveOut} />
    </div>
  );
}
