"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";

export interface SidebarProps {
  /** The signed-in person's location, if they have one. */
  location: { name: string; displayName: string } | null;
  /** Months with scripts for that location. */
  videoMonths: { month: string; label: string; isNew: boolean; current: boolean }[];
  libraryFolders: { id: string; name: string }[];
  admin: boolean;
  driveLink: string | null;
}

const BRAND_LINKS = [
  { hash: "logo-heading", label: "Logo" },
  { hash: "color-heading", label: "Colors" },
  { hash: "type-heading", label: "Typography" },
  { hash: "voice-heading", label: "How we sound" },
];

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

export function Sidebar({ location, videoMonths, libraryFolders, admin, driveLink }: SidebarProps) {
  const pathname = usePathname();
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
    <Link href={href} aria-current={active ? "page" : undefined}>
      {label}
      {extra}
    </Link>
  );

  return (
    <nav className={`sidebar${menuOpen ? " menu-open" : ""}`} aria-label="Main">
      <button type="button" className="sidebar-menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
        <span aria-hidden="true" className="burger" />
        Menu
      </button>

      <div className="sidebar-body">
        {location && (
          <div className="side-section">
            <p className="side-label">Zinga&rsquo;s of {location.displayName}</p>
            <ul className="side-list">
              <li>{link("/", "Overview", pathname === "/")}</li>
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
            </ul>
          </div>
        )}

        <div className="side-section">
          <p className="side-label">Marketing toolkit</p>
          <ul className="side-list">
            {!location && <li>{link("/", "Home", pathname === "/")}</li>}
            {!location && admin && <li>{link("/videos", "Videos", on("/videos"))}</li>}
            <Group href="/library" label="Library" active={pathname === "/library"} defaultOpen={on("/library")}>
              {libraryFolders.length === 0 ? (
                <li className="side-empty">No folders yet</li>
              ) : (
                libraryFolders.map((f) => <li key={f.id}>{link(`/library/${f.id}`, f.name, on(`/library/${f.id}`))}</li>)
              )}
            </Group>
            <Group href="/brand" label="Brand" active={pathname === "/brand" && !hash} defaultOpen={on("/brand")}>
              {BRAND_LINKS.map((b) => (
                <li key={b.hash}>{link(`/brand#${b.hash}`, b.label, pathname === "/brand" && hash === b.hash)}</li>
              ))}
            </Group>
            <li>{link("/shop", "Order & shop", on("/shop"))}</li>
            <li>{link("/search", "Search", on("/search"))}</li>
          </ul>
        </div>

        {admin && (
          <div className="side-section">
            <p className="side-label">HQ</p>
            <ul className="side-list">
              <li>{link("/admin/scripts", "Scripts", on("/admin/scripts"))}</li>
              <li>{link("/admin/locations", "Locations", on("/admin/locations"))}</li>
              <li>{link("/admin/videos", "Video reviews", on("/admin/videos"))}</li>
              <li>{link("/admin/people", "People", on("/admin/people"))}</li>
              <li>{link("/admin/announcements", "Announcements", on("/admin/announcements"))}</li>
              <li>{link("/admin/links", "Links", on("/admin/links"))}</li>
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
