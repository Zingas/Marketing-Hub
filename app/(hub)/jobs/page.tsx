import type { Metadata } from "next";
import { ClipMedia } from "@/components/ClipMedia";
import { JobUploader } from "@/components/JobUploader";
import { LocationPicker } from "@/components/LocationPicker";
import { NoPlace } from "@/components/NoPlace";
import { Notice } from "@/components/Notice";
import { RemoveFileButton } from "@/components/RemoveFileButton";
import { formatDate } from "@/lib/assets";
import { PRODUCTS } from "@/lib/jobs";
import { activeLocations, findLocation } from "@/lib/locations";
import { can } from "@/lib/permissions";
import { openPlace, sameName } from "@/lib/place";
import { canPlay, listJobs, uploadsEnabled } from "@/lib/uploads";
import { reviewAction } from "../admin/videos/actions";

export const metadata: Metadata = { title: "Job photos" };

type Props = { searchParams: Promise<{ location?: string; product?: string; notice?: string; error?: string }> };

export default async function JobsPage({ searchParams }: Props) {
  const params = await searchParams;
  const { viewer, settings, place, canSwitch } = await openPlace("hub", params.location);
  // HQ sees every location's until they pick one.
  const showing = canSwitch ? findLocation(settings, params.location) : place;
  const product = PRODUCTS.find((p) => p === params.product);
  const review = can(viewer, "review");
  const enabled = uploadsEnabled();
  const all =
    enabled && (canSwitch || place)
      ? await listJobs(canSwitch ? (showing?.name ?? null) : place!.name).catch((error) => {
          console.error("Job photos unavailable:", error);
          return null;
        })
      : [];
  const files = (all ?? []).filter((f) => !product || f.job!.product === product);
  const uploadTo = canSwitch ? showing : place;
  const query = new URLSearchParams({ ...(showing && canSwitch ? { location: showing.name } : {}), ...(product ? { product } : {}) }).toString();
  const back = `/jobs${query ? `?${query}` : ""}`;

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>Job photos</h1>
        <p>Photos and B-roll from real jobs, no script needed. HQ picks the best ones for ads, social posts and the videos you film.</p>
      </div>
      <Notice notice={params.notice} error={params.error} />

      {!enabled ? (
        <p className="muted">Uploads aren&rsquo;t turned on yet.</p>
      ) : !canSwitch && !place ? (
        <NoPlace viewer={viewer} />
      ) : (
        <>
          {uploadTo && can(viewer, "work") && <JobUploader location={uploadTo.name} town={uploadTo.town} />}

          <div className="toolbar">
            <h2 className="list-title">
              {showing ? `From ${showing.displayName}` : "From every location"} <span className="count">{files.length || ""}</span>
            </h2>
            <form action="/jobs" className="location-picker">
              {showing && canSwitch && <input type="hidden" name="location" value={showing.name} />}
              <label htmlFor="pick-product">Product</label>
              <select id="pick-product" name="product" defaultValue={product ?? ""}>
                <option value="">Every product</option>
                {PRODUCTS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
              <button type="submit" className="button secondary">
                Show
              </button>
            </form>
            {canSwitch && <LocationPicker action="/jobs" locations={activeLocations(settings)} current={showing?.name ?? ""} keep={{ product: product ?? "" }} all />}
          </div>

          {all === null ? (
            <p className="muted">Google Drive isn&rsquo;t responding right now. Try again in a few minutes.</p>
          ) : files.length === 0 ? (
            <div className="empty">
              <h2>No job photos yet</h2>
              <p>{review && !showing ? "They show up here as locations send them." : "Take a few before you start, then again when it's done. The same spot and time of day works best."}</p>
            </div>
          ) : (
            <ul className="clip-grid">
              {files.map((f) => (
                <li key={f.id} id={f.id} className={`clip${f.review ? ` ${f.review}` : ""}`}>
                  <ClipMedia file={f} playable={canPlay(f)} />
                  <div className="clip-info">
                    <strong>
                      {f.job!.product}, {f.job!.town}
                    </strong>
                    <span className="muted small">
                      {f.job!.moment}
                      {!showing && `, ${findLocation(settings, f.job!.location)?.displayName ?? f.job!.location}`}
                    </span>
                    <span className="muted small">
                      {f.name}, {formatDate(f.createdTime)}
                    </span>
                    <span className="muted small">Homeowner&rsquo;s yes confirmed by {f.job!.consentBy}</span>
                    {f.review === "approved" && <span className="review-tag approved">Picked by HQ</span>}
                    <span className="uploaded-actions">
                      {canPlay(f) && (
                        <a href={`/api/social/clips/${encodeURIComponent(f.id)}?download=1`}>
                          Download<span className="visually-hidden"> {f.name}</span>
                        </a>
                      )}
                      {review && (
                        <form action={reviewAction}>
                          <input type="hidden" name="file" value={f.id} />
                          <input type="hidden" name="back" value={back} />
                          <input type="hidden" name="decision" value={f.review === "approved" ? "clear" : "approved"} />
                          <button type="submit" className="link-button">
                            {f.review === "approved" ? "Take it out of the picks" : "Pick it for editors"}
                          </button>
                        </form>
                      )}
                      {(can(viewer, "hq") || (can(viewer, "work") && sameName(f.job!.location, viewer.location))) && (
                        <RemoveFileButton url={`/api/social/jobs?file=${encodeURIComponent(f.id)}`} name={f.name} />
                      )}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
