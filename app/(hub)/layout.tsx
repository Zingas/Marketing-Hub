import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { config, driveFolderUrl, isDemo, sheetUrl } from "@/lib/config";
import { categories, getIndex } from "@/lib/drive";
import { findLocation, monthsFor } from "@/lib/locations";
import { currentMonth, monthLabel } from "@/lib/months";
import { requireViewer } from "@/lib/session";
import { getSettings } from "@/lib/settings";

// Every page depends on who is signed in and on live Drive data.
export const dynamic = "force-dynamic";

export default async function HubLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  const admin = viewer.role === "admin";
  const [settings, index] = await Promise.all([getSettings(), getIndex().catch(() => null)]);

  const home = findLocation(settings, viewer.location);
  const thisMonth = currentMonth();
  const videoMonths = home
    ? monthsFor(settings, home.name)
        .reverse()
        .map((m) => ({ month: m, label: monthLabel(m), isNew: m > thisMonth, current: m === thisMonth }))
    : [];
  const libraryFolders = index ? categories(index).map((f) => ({ id: f.id, name: f.name })) : [];

  return (
    <>
      {isDemo && (
        <div className="demo-banner">
          <div className="wrap">You&rsquo;re looking at sample content. Connect Google Drive to show your real files (see README).</div>
        </div>
      )}
      <Header viewer={viewer} />
      <div className="hub-shell">
        <Sidebar
          location={home ? { name: home.name, displayName: home.displayName || home.name } : null}
          videoMonths={videoMonths}
          libraryFolders={libraryFolders}
          admin={admin}
          sheetLink={admin && !isDemo && config.settingsSheetId ? sheetUrl(config.settingsSheetId) : null}
          driveLink={admin && !isDemo && config.rootFolderId ? driveFolderUrl(config.rootFolderId) : null}
        />
        <div className="hub-main">
          <main id="main">{children}</main>
          <footer className="site-footer">
            <div className="wrap">
              <p>
                {config.supportEmail ? (
                  <>
                    Questions or missing something? Email <a href={`mailto:${config.supportEmail}`}>{config.supportEmail}</a>.
                  </>
                ) : (
                  "Zinga's franchise marketing hub"
                )}
              </p>
            </div>
          </footer>
        </div>
      </div>
    </>
  );
}
