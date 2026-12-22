import type { Metadata } from "next";
import Link from "next/link";
import { LocationPicker } from "@/components/LocationPicker";
import { Notice } from "@/components/Notice";
import { formatPlanDate, today } from "@/lib/dates";
import { activeLocations, findLocation } from "@/lib/locations";
import { monthLabel } from "@/lib/months";
import { can } from "@/lib/permissions";
import { getRecords } from "@/lib/records";
import { requirePermission } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { STAGES, type Stage } from "@/lib/videos";

export const metadata: Metadata = { title: "Editing board" };

type Props = { searchParams: Promise<{ location?: string; notice?: string; error?: string }> };

const MEANS: Record<Stage, string> = {
  Approved: "Clips are in. Ready for an editor.",
  Editing: "Someone's on it.",
  Ready: "Waiting for the location to post it.",
  Posted: "Live on social.",
};
const POSTED_SHOWN = 12;

export default async function EditingPage({ searchParams }: Props) {
  const viewer = await requirePermission("editing");
  const [params, settings, records] = await Promise.all([searchParams, getSettings(), getRecords()]);
  const place = findLocation(settings, params.location);
  const now = today();
  const videos = records.videos.filter((v) => !place || v.location.toLowerCase() === place.name.toLowerCase());
  const inStage = (stage: Stage) => {
    const list = videos.filter((v) => v.stage === stage);
    return stage === "Posted" ? list.sort((a, b) => b.postedOn.localeCompare(a.postedOn)).slice(0, POSTED_SHOWN) : list.sort((a, b) => (a.due || "9").localeCompare(b.due || "9"));
  };

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>Editing board</h1>
        <p>
          {can(viewer, "review")
            ? "Every video from approval to posted. A script lands here when you approve a clip for it."
            : "Pick a video, download its clips, and upload the finished cut. HQ checks it before the location sees it."}
        </p>
      </div>
      <Notice notice={params.notice} error={params.error} />
      <div className="toolbar">
        <span className="count">
          {videos.filter((v) => v.stage !== "Posted").length} in progress{place ? ` for ${place.displayName}` : ""}
        </span>
        <LocationPicker action="/editing" locations={activeLocations(settings)} current={place?.name ?? ""} all />
      </div>

      <div className="board">
        {STAGES.map((stage) => {
          const list = inStage(stage);
          return (
            <section key={stage} aria-labelledby={`stage-${stage}`}>
              <h2 id={`stage-${stage}`}>
                {stage} <span className="count">{list.length || ""}</span>
              </h2>
              <p className="muted small">{MEANS[stage]}</p>
              <ul>
                {list.map((v) => {
                  const late = v.due && v.due < now && (stage === "Approved" || stage === "Editing");
                  return (
                    <li key={v.id}>
                      <Link href={`/editing/${encodeURIComponent(v.id)}`}>
                        <strong>{v.title}</strong>
                        <span>
                          {findLocation(settings, v.location)?.displayName ?? v.location}, {monthLabel(v.month)}
                        </span>
                        {v.owner && <span>{v.owner}</span>}
                        {stage === "Posted" ? (
                          <span>Posted {formatPlanDate(v.postedOn, "short")}</span>
                        ) : v.due ? (
                          <span className={late ? "warn" : undefined}>
                            {late ? "Was due" : "Due"} {formatPlanDate(v.due, "short")}
                          </span>
                        ) : null}
                        {stage === "Editing" && v.file && <span className="pill gold">Cut uploaded</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
