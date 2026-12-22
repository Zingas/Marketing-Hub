import type { Metadata } from "next";
import Link from "next/link";
import { AssetGrid } from "@/components/AssetGrid";
import { formatBytes } from "@/lib/assets";
import { isDemo } from "@/lib/config";
import { folderPath } from "@/lib/drive";
import { getLibrary, savedFiles } from "@/lib/library";
import { can } from "@/lib/permissions";
import { requireViewer } from "@/lib/session";
import { MAX_ZIP_BYTES, sizeOf } from "@/lib/zip-limit";

export const metadata: Metadata = { title: "Saved files" };

export default async function SavedPage() {
  const viewer = await requireViewer();
  const [index, saved] = await Promise.all([getLibrary(), savedFiles(viewer, 3_000)]);
  const files = saved.map((id) => index.assets[id]).filter(Boolean);
  const ready = files.filter((f) => !f.locked);
  const total = sizeOf(ready);
  const left = saved.length - ready.length;

  return (
    <div className="wrap">
      <div className="page-head with-action">
        <div>
          <h1>Saved files</h1>
          <p>Your own list. Open any library file and choose &ldquo;Save to my list&rdquo;, then download them all at once.</p>
        </div>
        {ready.length > 0 && total <= MAX_ZIP_BYTES && (
          <a className="button gold" href="/api/saved/zip" download>
            Download all ({formatBytes(total)})
          </a>
        )}
      </div>
      {total > MAX_ZIP_BYTES && (
        <p className="warn">
          These add up to {formatBytes(total)}. One download can hold {formatBytes(MAX_ZIP_BYTES)}, so take a few off the list or download the big ones by themselves.
        </p>
      )}
      {left > 0 && (
        <p className="muted">
          {left} {left === 1 ? "file you saved has" : "files you saved have"} left the library or been replaced, so {left === 1 ? "it isn't" : "they aren't"} in the download.
        </p>
      )}
      {files.length ? (
        <AssetGrid assets={files.map((a) => ({ ...a, path: folderPath(index, a.folderId) }))} filterable canStream={!isDemo} isAdmin={can(viewer, "hq")} saved={saved} />
      ) : (
        <div className="empty">
          <h2>Nothing saved yet</h2>
          <p>Saved files are only yours. Nobody else sees this list.</p>
          <Link className="button secondary" href="/library">
            Browse the library
          </Link>
        </div>
      )}
    </div>
  );
}
