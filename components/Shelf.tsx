import Link from "next/link";
import { extensionOf, formatBytes, formatDate } from "@/lib/assets";
import { activeLocations, locationHref } from "@/lib/locations";
import type { HubLocation, HubSettings, LocationDoc } from "@/lib/types";
import { LocationPicker } from "./LocationPicker";

interface Props {
  /** Null when Google Drive can't be read. */
  files: LocationDoc[] | null;
  /** Null when HQ hasn't picked a location, or the person isn't linked to one. */
  place: HubLocation | null;
  settings: HubSettings;
  /** HQ can look at any location's files. */
  canSwitch: boolean;
  /** HQ admins add and remove the files. */
  canEdit: boolean;
  /** The page this is on, for the location picker. */
  action: string;
  className?: string;
}

/** One location's own logo, sign, wrap and card files, kept apart from the ones every location shares. */
export function Shelf({ files, place, settings, canSwitch, canEdit, action, className = "section shelf" }: Props) {
  if (!place && !canSwitch) return null;
  const display = place?.displayName || place?.name;
  const href = (id: string, inline: boolean) =>
    `/api/locations/files/${encodeURIComponent(id)}?${new URLSearchParams({ shelf: "1", location: place!.name, ...(inline ? { inline: "1" } : {}) })}`;
  return (
    <section className={className} aria-labelledby="shelf-heading">
      <div className="section-head">
        <h2 id="shelf-heading">{place ? `Made for ${display}` : "Made for one location"}</h2>
        {canSwitch && <LocationPicker action={action} locations={activeLocations(settings)} current={place?.name ?? ""} all />}
      </div>
      {!place ? (
        <p>Pick a location to see its own logo, sign, wrap and card files. The files below are the ones every location shares.</p>
      ) : (
        <>
          <p>
            {canSwitch ? `${display}\u2019s own logo, sign, wrap and card files. Only HQ and people at ${display} can see them.` : "Your own logo, sign, wrap and card files. Only your location and HQ can see them."}
            {canEdit && (
              <>
                {" "}
                <Link href={`${locationHref(place.name)}#shelf-heading`}>Add or remove files</Link>
              </>
            )}
          </p>
          {files === null ? (
            <p className="muted">These files can&rsquo;t be loaded right now. Try again in a few minutes.</p>
          ) : files.length === 0 ? (
            <p className="shelf-empty">
              {canSwitch ? (
                `Nothing has been added for ${display} yet.`
              ) : (
                <>
                  Nothing here yet. HQ adds these files for you. Need one now? <Link href="/requests">Ask the marketing team</Link>.
                </>
              )}
            </p>
          ) : (
            <ul className="doc-admin">
              {files.map((f) => (
                <li key={f.id}>
                  <span className="doc-name">
                    <a href={href(f.id, true)} target="_blank" rel="noreferrer">
                      {f.name}
                    </a>
                    <span className="muted small">{[extensionOf(f.name).toUpperCase(), formatBytes(f.size), `updated ${formatDate(f.modifiedTime)}`].filter(Boolean).join(" · ")}</span>
                  </span>
                  <a className="button secondary" href={href(f.id, false)} download>
                    Download<span className="visually-hidden"> {f.name}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
