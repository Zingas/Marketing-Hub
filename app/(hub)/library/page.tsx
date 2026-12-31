import type { Metadata } from "next";
import { CategoryGrid } from "@/components/CategoryGrid";
import { Shelf } from "@/components/Shelf";
import { categories } from "@/lib/drive";
import { getLibrary } from "@/lib/library";
import { docsEnabled, readShelf } from "@/lib/location-files";
import { can } from "@/lib/permissions";
import { openToolkit } from "@/lib/place";

export const metadata: Metadata = { title: "Library" };

type Props = { searchParams: Promise<{ location?: string }> };

export default async function LibraryPage({ searchParams }: Props) {
  const { viewer, settings, place, canSwitch } = await openToolkit((await searchParams).location);
  const [index, own] = await Promise.all([getLibrary(), place && docsEnabled() ? readShelf(place.name) : []]);
  const root = index.folders[index.rootId];
  return (
    <div className="wrap">
      <div className="page-head">
        <h1>Library</h1>
        <p>{root.description || "Every approved logo, photo, video and print file. Everything here is cleared for use in your territory."}</p>
      </div>
      {docsEnabled() && <Shelf files={own} place={place} settings={settings} canSwitch={canSwitch} canEdit={can(viewer, "hq")} action="/library" />}
      <div style={{ paddingBottom: 80 }}>
        <h2 className="list-title">Shared with every location</h2>
        <CategoryGrid index={index} folders={categories(index)} />
      </div>
    </div>
  );
}
