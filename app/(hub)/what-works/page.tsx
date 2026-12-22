import type { Metadata } from "next";
import Link from "next/link";
import { ClipMedia } from "@/components/ClipMedia";
import { ConfirmButton } from "@/components/ConfirmButton";
import { videoSrc } from "@/components/FinishedVideos";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { activeLocations, findLocation } from "@/lib/locations";
import { monthLabel } from "@/lib/months";
import { can } from "@/lib/permissions";
import { getRecords, recordsEnabled } from "@/lib/records";
import { requireViewer } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import type { Rec } from "@/lib/tables";
import type { HubLocation, HubSettings } from "@/lib/types";
import { canPlay } from "@/lib/uploads";
import { isOut } from "@/lib/videos";
import { WINNER_KINDS } from "@/lib/winners";
import { removeWinnerAction, saveWinnerAction } from "./actions";

export const metadata: Metadata = { title: "What works" };

type Props = { searchParams: Promise<{ kind?: string; notice?: string; error?: string }> };

function WinnerFields({ id, winner, videos, settings, locations }: { id: string; winner?: Rec<"winners">; videos: Rec<"videos">[]; settings: HubSettings; locations: HubLocation[] }) {
  return (
    <>
      <div className="field-row">
        <div className="field">
          <label htmlFor={`${id}-title`}>Name</label>
          <input id={`${id}-title`} name="title" required maxLength={120} defaultValue={winner?.title ?? ""} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-video`}>Finished video (optional)</label>
          <select id={`${id}-video`} name="video" defaultValue={winner?.video ?? ""}>
            <option value="">Not a video from the hub</option>
            {videos.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title}, {findLocation(settings, v.location)?.displayName ?? v.location}, {monthLabel(v.month)}
              </option>
            ))}
          </select>
          <p className="hint">Every location can play it here.</p>
        </div>
        <div className="field">
          <label htmlFor={`${id}-kind`}>Kind, if it isn&rsquo;t a video</label>
          <select id={`${id}-kind`} name="kind" defaultValue={winner?.kind || "Offer"}>
            {WINNER_KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-location`}>Where it ran</label>
          <select id={`${id}-location`} name="location" defaultValue={winner?.location ?? ""}>
            <option value="">More than one place</option>
            {locations.map((l) => (
              <option key={l.name} value={l.name}>
                {l.displayName}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-why`}>Why it worked</label>
        <textarea id={`${id}-why`} name="why" rows={2} required maxLength={600} defaultValue={winner?.why ?? ""} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-how`}>How to use it</label>
        <textarea id={`${id}-how`} name="how" rows={2} maxLength={1500} defaultValue={winner?.how ?? ""} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-link`}>Link (optional)</label>
        <input id={`${id}-link`} name="link" defaultValue={winner?.link ?? ""} placeholder="https://" autoComplete="off" />
      </div>
    </>
  );
}

export default async function WhatWorksPage({ searchParams }: Props) {
  const viewer = await requireViewer();
  const [params, settings, records] = await Promise.all([searchParams, getSettings(), getRecords()]);
  const hq = can(viewer, "hq") && recordsEnabled();
  const kind = WINNER_KINDS.find((k) => k === params.kind);
  const all = [...records.winners].sort((a, b) => b.addedOn.localeCompare(a.addedOn));
  const list = all.filter((w) => !kind || w.kind === kind);
  const kinds = WINNER_KINDS.filter((k) => all.some((w) => w.kind === k));
  const finished = records.videos.filter(isOut);
  const active = activeLocations(settings);

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>What works</h1>
        <p>The videos, offers and ads that did best in other markets, so you can start with something proven.</p>
      </div>
      <Notice notice={params.notice} error={params.error} />
      {hq && (
        <details className="edit-panel" key={`add-${all.length}`}>
          <summary>Add something that worked</summary>
          <SaveForm action={saveWinnerAction}>
            <WinnerFields id="new" videos={finished} settings={settings} locations={active} />
            <button type="submit" className="button gold">
              Add it
            </button>
          </SaveForm>
        </details>
      )}
      {kinds.length > 1 && (
        <nav className="filters" aria-label="Show">
          <Link className="filter" href="/what-works" aria-current={!kind ? "true" : undefined}>
            All
          </Link>
          {kinds.map((k) => (
            <Link key={k} className="filter" href={`/what-works?kind=${encodeURIComponent(k)}`} aria-current={kind === k ? "true" : undefined}>
              {k === "Something else" ? "Other" : `${k}s`}
            </Link>
          ))}
        </nav>
      )}
      {list.length === 0 ? (
        <p className="muted">Nothing here yet. HQ adds the best ones as results come in.</p>
      ) : (
        <ul className="finished-list winners">
          {list.map((w) => {
            const video = finished.find((v) => v.id === w.video);
            return (
              <li key={w.ref} className="finished">
                {video && <ClipMedia file={{ id: video.file, name: video.fileName, mimeType: "video/mp4" }} playable={canPlay({ id: video.file })} src={videoSrc(video.id)} />}
                <div className="finished-info">
                  <h2>{w.title}</h2>
                  <p className="muted small">
                    {w.kind}
                    {w.location ? ` from ${findLocation(settings, w.location)?.displayName ?? w.location}` : ""}
                  </p>
                  <p>
                    <strong>Why it worked:</strong> {w.why}
                  </p>
                  {w.how && (
                    <p>
                      <strong>How to use it:</strong> {w.how}
                    </p>
                  )}
                  {w.link && (
                    <a href={w.link} target="_blank" rel="noreferrer">
                      Take a look
                    </a>
                  )}
                  {hq && (
                    <details className="edit-row">
                      <summary>
                        Edit<span className="visually-hidden"> {w.title}</span>
                      </summary>
                      <SaveForm action={saveWinnerAction}>
                        <input type="hidden" name="id" value={w.id} />
                        <input type="hidden" name="ref" value={w.ref} />
                        <WinnerFields id={w.id} winner={w} videos={finished} settings={settings} locations={active} />
                        <button type="submit" className="button">
                          Save
                        </button>
                      </SaveForm>
                      <form action={removeWinnerAction} className="remove-form">
                        <input type="hidden" name="id" value={w.id} />
                        <ConfirmButton className="link-button danger" message={`Remove ${w.title}?`}>
                          Remove it
                        </ConfirmButton>
                      </form>
                    </details>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
