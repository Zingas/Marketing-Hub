import Link from "next/link";
import { can } from "@/lib/permissions";
import type { Viewer } from "@/lib/types";

/** What a page about one location shows when there isn't one yet. */
export function NoPlace({ viewer }: { viewer: Viewer }) {
  return (
    <div className="empty">
      <h2>No location yet</h2>
      <p>
        {can(viewer, "hq") ? (
          <>
            <Link href="/admin/locations/new">Add the first location</Link> and this page fills in for it.
          </>
        ) : (
          "Your account isn't linked to a location yet. Ask the marketing team to add you to yours."
        )}
      </p>
    </div>
  );
}
