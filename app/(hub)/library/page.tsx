import type { Metadata } from "next";
import { CategoryGrid } from "@/components/CategoryGrid";
import { Shelf } from "@/components/Shelf";
import { categories } from "@/lib/drive";
import { getLibrary } from "@/lib/library";
import { docsEnabled, listDocs } from "@/lib/location-files";
import { findLocation } from "@/lib/locations";
import { requireViewer } from "@/lib/session";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Library" };

export default async function LibraryPage() {
  const viewer = await requireViewer();
  const [index, settings] = await Promise.all([getLibrary(), getSettings()]);
  const place = findLocation(settings, viewer.location);
  // The shared library still opens if the shelf can't be read.
  const shelf =
    place && docsEnabled()
      ? await listDocs(place.name, false, "shelf").catch((error) => {
          console.error("Shelf unavailable:", error);
          return [];
        })
      : [];
  const root = index.folders[index.rootId];
  return (
    <div className="wrap">
      <div className="page-head">
        <h1>Library</h1>
        <p>{root.description || "Every approved logo, photo, video and print file. Everything here is cleared for use in your territory."}</p>
      </div>
      {place && shelf.length > 0 && <Shelf files={shelf} display={place.displayName} location={place.name} />}
      <div style={{ paddingBottom: 80 }}>
        {place && shelf.length > 0 && <h2 className="list-title">Shared with every location</h2>}
        <CategoryGrid index={index} folders={categories(index)} />
      </div>
    </div>
  );
}
