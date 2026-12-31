import Link from "next/link";
import { signOut } from "@/auth";
import { isDemo } from "@/lib/config";
import { can } from "@/lib/permissions";
import type { Viewer } from "@/lib/types";
import { stopViewing } from "@/lib/view-as";
import { Logo } from "./Logo";

interface Props {
  viewer: Viewer;
  /** An HQ admin is viewing the hub as someone else, so the way back takes the place of signing out. */
  viewing: boolean;
}

export function Header({ viewer, viewing }: Props) {
  async function signOutAction() {
    "use server";
    await stopViewing();
    await signOut({ redirectTo: "/login" });
  }

  return (
    <header className="site-header">
      <div className="wrap">
        <Link href={can(viewer, "hub") ? "/" : "/editing"} className="brand-link">
          <Logo markColor="var(--gold)" title="Zinga's Marketing Hub home" />
          <span>Marketing Hub</span>
        </Link>
        {can(viewer, "hub") ? (
          <form action="/search" role="search" className="header-search">
            <label htmlFor="header-q" className="visually-hidden">
              Search the library
            </label>
            <input id="header-q" name="q" type="search" placeholder="Search logos, photos, print files" />
          </form>
        ) : (
          <span className="header-search" />
        )}
        <div className="account">
          <span className="account-name">{viewer.name}</span>
          {viewing ? (
            <form action="/api/view-as" method="post">
              <button type="submit" className="switch-back">
                Switch back to {(viewer.viewedBy ?? viewer).name.split(/\s+/)[0]}
              </button>
            </form>
          ) : (
            <>
              {can(viewer, "hq") && <Link href="/admin/people">View as</Link>}
              {!isDemo && (
                <form action={signOutAction}>
                  <button type="submit">Sign out</button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </header>
  );
}
