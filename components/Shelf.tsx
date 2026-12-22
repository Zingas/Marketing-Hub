import { extensionOf, formatBytes, formatDate } from "@/lib/assets";
import type { LocationDoc } from "@/lib/types";

/** A location's own logo, wrap, sign and card files, shown above the shared library. */
export function Shelf({ files, display, location }: { files: LocationDoc[]; display: string; location: string }) {
  const href = (id: string, inline: boolean) => `/api/locations/files/${encodeURIComponent(id)}?${new URLSearchParams({ shelf: "1", location, ...(inline ? { inline: "1" } : {}) })}`;
  return (
    <section className="section shelf" aria-labelledby="shelf-heading">
      <h2 id="shelf-heading">Made for {display}</h2>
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
    </section>
  );
}
