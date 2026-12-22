import type { Metadata } from "next";
import Link from "next/link";
import { AssetGrid } from "@/components/AssetGrid";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { displayName, formatDate } from "@/lib/assets";
import { isDemo } from "@/lib/config";
import { formatPlanDate } from "@/lib/dates";
import { folderPath, getIndex } from "@/lib/drive";
import { getLibrary, savedFiles } from "@/lib/library";
import { currentWrap, wrapFiles } from "@/lib/library-view";
import { can } from "@/lib/permissions";
import { getRecords, recordsEnabled } from "@/lib/records";
import { requireViewer } from "@/lib/session";
import { signOffAction } from "./actions";

export const metadata: Metadata = { title: "Vehicle wrap" };

type Props = { searchParams: Promise<{ notice?: string; error?: string }> };

export default async function WrapPage({ searchParams }: Props) {
  const viewer = await requireViewer();
  const [params, index, library, records, saved] = await Promise.all([searchParams, getIndex(), getLibrary(), getRecords(), savedFiles(viewer)]);
  const hq = can(viewer, "hq");
  const current = currentWrap(records);
  const files = current.map((w) => library.assets[w.file]).filter(Boolean);
  const missing = current.filter((w) => !library.assets[w.file]);
  const choices = wrapFiles(index).sort((a, b) => a.name.localeCompare(b.name));
  const older = records.wraps.filter((w) => w.status !== "Current").sort((a, b) => b.approvedOn.localeCompare(a.approvedOn));
  const signed = current[0];

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>Vehicle wrap</h1>
        <p>{signed ? "The one approved wrap. Send these files to your wrap shop." : "HQ hasn't signed off a wrap yet. Check with HQ before you print one."}</p>
      </div>
      <Notice notice={params.notice} error={params.error} />

      {signed && (
        <section aria-labelledby="current-wrap">
          <h2 id="current-wrap" className="list-title">
            Approved {formatPlanDate(signed.approvedOn)}
            {signed.approvedBy ? ` by ${signed.approvedBy}` : ""}
          </h2>
          {signed.note && <p>{signed.note}</p>}
          {files.length > 0 && <AssetGrid key={files.map((f) => f.id).join()} assets={files} canStream={!isDemo} isAdmin={hq} saved={saved} />}
          {missing.length > 0 && <p className="warn">{missing.map((w) => w.name).join(", ")} can&rsquo;t be found in the library right now. {hq ? "Check it's still in the hub folder in Drive." : "Ask HQ for it."}</p>}
          {!hq && (
            <p className="muted">
              <Link href="/vendors">See approved wrap shops</Link> or <Link href="/requests">ask for a wrap for a different vehicle</Link>.
            </p>
          )}
        </section>
      )}

      {hq && recordsEnabled() && (
        <details className="edit-panel" key={signed?.id ?? "first"} open={!signed}>
          <summary>{signed ? "Sign off a newer version" : "Sign off the current wrap"}</summary>
          {choices.length === 0 ? (
            <p className="muted">There are no files in a folder with &ldquo;wrap&rdquo; in its name. Add the wrap files to the library in Drive first.</p>
          ) : (
            <SaveForm action={signOffAction}>
              <fieldset className="field">
                <legend>Tick every file that&rsquo;s part of the approved wrap</legend>
                {choices.map((a) => (
                  <label key={a.id} className="choice">
                    <input type="checkbox" name="file" value={a.id} defaultChecked={current.some((w) => w.file === a.id)} />
                    <span>
                      {a.name}
                      <span className="muted small">
                        {" "}
                        {folderPath(index, a.folderId)}, updated {formatDate(a.modifiedTime)}
                      </span>
                    </span>
                  </label>
                ))}
                <p className="hint">Everything you leave blank locks: locations can see it&rsquo;s an old version but can&rsquo;t download it.</p>
              </fieldset>
              <div className="field">
                <label htmlFor="wrap-note">Note (optional)</label>
                <textarea id="wrap-note" name="note" rows={2} maxLength={500} placeholder="For Ford Transit, medium roof. Phone number goes on the rear doors." />
              </div>
              <button type="submit" className="button gold">
                Sign it off
              </button>
            </SaveForm>
          )}
        </details>
      )}

      {older.length > 0 && (
        <details className="edit-panel">
          <summary>Older versions ({older.length})</summary>
          <ul className="plain-list">
            {older.map((w) => (
              <li key={w.id}>
                {w.name || displayName(index.assets[w.file]?.name ?? "A file that's gone")}, approved {formatPlanDate(w.approvedOn)}
                {w.approvedBy ? ` by ${w.approvedBy}` : ""}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
