import type { Metadata } from "next";
import Link from "next/link";
import { LocationFields } from "@/components/LocationFields";
import { Notice } from "@/components/Notice";
import { requireAdmin } from "@/lib/session";
import { createLocationAction } from "../actions";

export const metadata: Metadata = { title: "Add a location" };

type Props = { searchParams: Promise<{ error?: string }> };

export default async function NewLocationPage({ searchParams }: Props) {
  await requireAdmin();
  const { error } = await searchParams;
  return (
    <div className="wrap narrow">
      <nav aria-label="Breadcrumb" className="crumbs-nav">
        <ol className="crumbs">
          <li>
            <Link href="/admin/locations">Locations</Link>
          </li>
          <li aria-current="page">Add a location</li>
        </ol>
      </nav>
      <div className="page-head">
        <h1>Add a location</h1>
        <p>You can add people, the year-one plan and other documents on the next page.</p>
      </div>
      <Notice error={error} />
      <form action={createLocationAction} className="form-card">
        <div className="field">
          <label htmlFor="name">Location</label>
          <input id="name" name="name" required maxLength={80} placeholder="Vero Beach, FL" />
          <p className="hint">
            The name HQ uses for this location. It&rsquo;s also the folder name in Google Drive and the Location column in the sheet, so it can&rsquo;t be
            changed later.
          </p>
        </div>
        <LocationFields />
        <div className="form-actions">
          <button type="submit" className="button gold">
            Add the location
          </button>
          <Link href="/admin/locations" className="button secondary">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
