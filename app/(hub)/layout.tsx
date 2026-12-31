import { redirect } from "next/navigation";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { config, driveFolderUrl, isDemo } from "@/lib/config";
import { categories } from "@/lib/drive";
import { getLibrary } from "@/lib/library";
import { activeLocations, findLocation, monthsFor } from "@/lib/locations";
import { currentMonth, monthLabel } from "@/lib/months";
import { can, ROLE_LABELS, ROLES } from "@/lib/permissions";
import { getRecordsOrEmpty } from "@/lib/records";
import { needsReply } from "@/lib/request-kinds";
import { getViewer } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { needAttention } from "@/lib/spend-watch";
import { viewingAs } from "@/lib/view-as";
import { switchDemoRole } from "./demo-role";

// Every page depends on who is signed in and on live Drive data.
export const dynamic = "force-dynamic";

/** The frame around every page. Each page checks for itself that the person may see it. */
export default async function HubLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  const viewing = Boolean(await viewingAs());
  const hub = can(viewer, "hub");
  const hq = can(viewer, "hq");
  const review = can(viewer, "review");
  const [settings, index, records] = await Promise.all([
    getSettings(),
    hub ? getLibrary().catch(() => null) : null,
    // The counts beside HQ's links can be a little behind.
    review ? getRecordsOrEmpty(30_000) : null,
  ]);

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
          <div className="wrap">
            <span>You&rsquo;re looking at sample content. Connect Google Drive to show your real files (see README).</span>
            <form action={switchDemoRole}>
              <label htmlFor="demo-role">Look around as</label>
              <select id="demo-role" name="role" defaultValue={viewer.role} key={viewer.role}>
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
              <button type="submit">Switch</button>
            </form>
          </div>
        </div>
      )}
      {viewing && (
        <div className="viewing-banner" role="status">
          <div className="wrap">
            {viewer.viewedBy ? (
              <>
                You&rsquo;re viewing the hub as <strong>{viewer.name}</strong> ({[ROLE_LABELS[viewer.role], home?.displayName].filter(Boolean).join(", ")}). You can look around, but nothing you press is saved or sent.
              </>
            ) : (
              "You can't view the hub as that person anymore, so this is your own view. Switch back to make changes."
            )}
          </div>
        </div>
      )}
      <Header viewer={viewer} viewing={viewing} />
      <div className="hub-shell">
        <Sidebar
          location={hub && home ? { name: home.name, displayName: home.displayName || home.name } : null}
          locations={can(viewer, "allLocations") ? activeLocations(settings).map((l) => ({ name: l.name, displayName: l.displayName || l.name })) : []}
          videoMonths={videoMonths}
          libraryFolders={libraryFolders}
          allowed={{ hub, hq, review, editing: can(viewer, "editing"), money: can(viewer, "money"), allLocations: can(viewer, "allLocations") }}
          waiting={{
            emails: hq ? (records?.outbox.filter((e) => e.status === "Waiting" || e.status === "Failed").length ?? 0) : 0,
            requests: records?.requests.filter(needsReply).length ?? 0,
            access: hq ? (records?.access.filter((a) => a.status === "New").length ?? 0) : 0,
            spend: hq && records ? needAttention(settings, records, thisMonth) : 0,
            editing: records?.videos.filter((v) => v.stage === "Editing" && v.file).length ?? 0,
          }}
          driveLink={hq && !isDemo && config.rootFolderId ? driveFolderUrl(config.rootFolderId) : null}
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
