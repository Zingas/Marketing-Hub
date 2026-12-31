"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";

export interface SidebarProps {
  /** The signed-in person's location, if they have one. */
  location: { name: string; displayName: string } | null;
  /** Every location, for people who can look at any of them. */
  locations: { name: string; displayName: string }[];
  /** Months with scripts for that location. */
  videoMonths: { month: string; label: string; isNew: boolean; current: boolean }[];
  libraryFolders: { id: string; name: string }[];
  /** What this person may open (see lib/permissions.ts). */
  allowed: Record<"hub" | "hq" | "review" | "editing" | "money" | "allLocations", boolean>;
  /** How many things are waiting for HQ. */
  waiting: Record<"emails" | "requests" | "access" | "editing" | "spend", number>;
  driveLink: string | null;
}

const BRAND_LINKS = [
  { hash: "logo-heading", label: "Logo" },
  { hash: "color-heading", label: "Colors" },
  { hash: "type-heading", label: "Typography" },
  { hash: "voice-heading", label: "How we sound" },
];

/** The pages that take ?location=, so HQ stays on the location they're looking at. */
const KEEPS_LOCATION = new Set(["/videos", "/jobs", "/requests", "/calendar", "/partners", "/fund", "/spend", "/scorecard", "/report", "/ask", "/library", "/brand"]);

/** The location in the address: ?location=, "View their page" (/?as=), or its page under HQ. */
function locationInUrl(pathname: string, params: URLSearchParams): string {
  if (pathname === "/") return params.get("as") ?? "";
  const own = pathname.match(/^\/admin\/locations\/([^/]+)$/)?.[1];
  return own ? decodeURIComponent(own) : (params.get("location") ?? "");
}

function Chevron() {
  return (
    <svg className="chev" viewBox="0 0 12 12" aria-hidden="true" width="12" height="12">
      <path d="M4 2.5 7.5 6 4 9.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A link with a button beside it that shows or hides the links under it. */
function Group({
  href,
  label,
  active,
  defaultOpen,
  children,
}: {
  href: string;
  label: string;
  active: boolean;
  defaultOpen: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  useEffect(() => {
    if (defaultOpen) setOpen(true);
  }, [defaultOpen]);
  return (
    <li className={`side-group${open ? " open" : ""}`}>
      <div className="side-row">
        <Link href={href} aria-current={active ? "page" : undefined}>
          {label}
        </Link>
        <button type="button" className="side-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
          <span className="visually-hidden">{open ? `Hide ${label}` : `Show ${label}`}</span>
          <Chevron />
        </button>
      </div>
      <ul id={id} className="side-sub" hidden={!open}>
        {children}
      </ul>
    </li>
  );
}

export function Sidebar({ location: own, locations, videoMonths, libraryFolders, allowed, waiting, driveLink }: SidebarProps) {
  const pathname = usePathname();
  const looking = locationInUrl(pathname, useSearchParams()).toLowerCase();
  const picked = (looking && locations.find((l) => l.name.toLowerCase() === looking)) || null;
  // Someone at HQ looking at a location other than their own.
  const viewing = picked && picked.name !== own?.name ? picked : null;
  const location = viewing ? null : own;
  const at = (href: string) => {
    if (!picked) return href;
    const [path, hash] = href.split("#");
    if (path === "/") return viewing ? `/?as=${encodeURIComponent(picked.name)}` : path;
    return KEEPS_LOCATION.has(path) ? `${path}?location=${encodeURIComponent(picked.name)}${hash ? `#${hash}` : ""}` : href;
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const [hash, setHash] = useState("");

  // Close the phone menu after moving to another page.
  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    const read = () => setHash(window.location.hash.slice(1));
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [pathname]);

  const on = (prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);
  const link = (href: string, label: string, active: boolean, extra?: React.ReactNode) => (
    <Link href={at(href)} aria-current={active ? "page" : undefined}>
      {label}
      {extra}
    </Link>
  );

  const item = (href: string, label: string, { exact, count }: { exact?: boolean; count?: number } = {}) => (
    <li>
      {link(
        href,
        label,
        exact ? pathname === href : on(href),
        count ? (
          <span className="side-count">
            {count}
            <span className="visually-hidden"> waiting</span>
          </span>
        ) : null,
      )}
    </li>
  );

  return (
    <nav className={`sidebar${menuOpen ? " menu-open" : ""}`} aria-label="Main">
      <button type="button" className="sidebar-menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
        <span aria-hidden="true" className="burger" />
        Menu
      </button>

      <div className="sidebar-body">
        {allowed.hub && (
          <div className="side-section">
            <p className="side-label">{viewing ? `Viewing ${viewing.displayName}` : location ? <>Zinga&rsquo;s of {location.displayName}</> : "Locations"}</p>
            <ul className="side-list">
              {item("/", location || viewing ? "Overview" : "Home", { exact: true })}
              {location ? (
                <Group href="/videos" label="Videos" active={pathname === "/videos"} defaultOpen={on("/videos")}>
                  {videoMonths.length === 0 ? (
                    <li className="side-empty">No scripts posted yet</li>
                  ) : (
                    videoMonths.map((m) => (
                      <li key={m.month}>
                        <Link href={`/videos?month=${m.month}`}>
                          {m.label}
                          {m.isNew ? <span className="side-badge">New</span> : null}
                          {m.current ? <span className="side-note">This month</span> : null}
                        </Link>
                      </li>
                    ))
                  )}
                </Group>
              ) : (
                item("/videos", "Videos")
              )}
              {item("/jobs", "Job photos")}
              {item("/requests", "Questions and requests", { count: waiting.requests })}
              {item("/calendar", "Calendar")}
              {item("/partners", "Referral partners")}
            </ul>
          </div>
        )}

        {allowed.money && (
          <div className="side-section">
            <p className="side-label">Budget and results</p>
            <ul className="side-list">
              {item("/fund", "Go-to-market fund")}
              {item("/spend", "Spend against plan")}
              {item("/scorecard", "Scorecard")}
              {item("/report", "Monthly report")}
              {item("/shared-fund", "Shared marketing fund")}
            </ul>
          </div>
        )}

        {allowed.hub && (
          <div className="side-section">
            <p className="side-label">Marketing toolkit</p>
            <ul className="side-list">
              {item("/ask", "Ask the hub")}
              <Group href={at("/library")} label="Library" active={pathname === "/library"} defaultOpen={on("/library")}>
                {libraryFolders.length === 0 ? (
                  <li className="side-empty">No folders yet</li>
                ) : (
                  libraryFolders.map((f) => <li key={f.id}>{link(`/library/${f.id}`, f.name, on(`/library/${f.id}`))}</li>)
                )}
              </Group>
              {item("/saved", "Saved files")}
              {item("/search", "Search")}
              <Group href={at("/brand")} label="Brand" active={pathname === "/brand" && !hash} defaultOpen={on("/brand")}>
                {BRAND_LINKS.map((b) => (
                  <li key={b.hash}>{link(`/brand#${b.hash}`, b.label, pathname === "/brand" && hash === b.hash)}</li>
                ))}
              </Group>
              {item("/wrap", "Vehicle wrap")}
              {item("/what-works", "What works")}
              {item("/vendors", "Vendors")}
              {item("/shop", "Order & shop")}
            </ul>
          </div>
        )}

        {allowed.editing && (
          <div className="side-section">
            <p className="side-label">{allowed.review ? "HQ" : "Editing"}</p>
            <ul className="side-list">
              {allowed.review && item("/admin/team", "Team tasks")}
              {allowed.review && item("/admin/videos", "Video reviews")}
              {item("/editing", "Editing board", { count: allowed.review ? waiting.editing : 0 })}
              {allowed.hq && (
                <>
                  {item("/admin/emails", "Emails", { count: waiting.emails })}
                  {item("/admin/scripts", "Scripts")}
                  {item("/admin/announcements", "Announcements")}
                  {item("/admin/locations", "Locations")}
                  {item("/admin/people", "People", { count: waiting.access })}
                  {item("/admin/files", "Library names and tags")}
                  {item("/admin/spend", "Spend tracker", { count: waiting.spend })}
                  {item("/admin/minimums", "Franchise minimums")}
                  {item("/admin/links", "Links")}
                  {item("/admin/database", "Database")}
                </>
              )}
              {driveLink && (
                <li>
                  <a href={driveLink} target="_blank" rel="noreferrer">
                    Hub folder in Drive <span className="side-ext" aria-hidden="true">↗</span>
                  </a>
                </li>
              )}
            </ul>
          </div>
        )}
      </div>
    </nav>
  );
}
