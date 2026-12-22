import type { Metadata } from "next";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LocationTicks } from "@/components/LocationTicks";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { activeLocations, findLocation } from "@/lib/locations";
import { splitList } from "@/lib/names";
import { can } from "@/lib/permissions";
import { isForLocations } from "@/lib/place";
import { getRecords, recordsEnabled } from "@/lib/records";
import { requireViewer } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import type { Rec } from "@/lib/tables";
import type { HubLocation } from "@/lib/types";
import { removeVendorAction, saveVendorAction } from "./actions";

export const metadata: Metadata = { title: "Vendors" };

type Props = { searchParams: Promise<{ notice?: string; error?: string }> };

function VendorFields({ id, vendor, locations }: { id: string; vendor?: Rec<"vendors">; locations: HubLocation[] }) {
  const box = (key: "name" | "what" | "contact" | "phone" | "email" | "website", label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className="field">
      <label htmlFor={`${id}-${key}`}>{label}</label>
      <input id={`${id}-${key}`} name={key} defaultValue={vendor?.[key] ?? ""} autoComplete="off" {...extra} />
    </div>
  );
  return (
    <>
      <div className="field-row three">
        {box("name", "Vendor", { required: true, maxLength: 100 })}
        {box("what", "What they're for", { required: true, maxLength: 100, placeholder: "Vehicle wraps" })}
        {box("contact", "Contact person", { maxLength: 80 })}
        {box("phone", "Phone", { type: "tel", maxLength: 40 })}
        {box("email", "Email", { type: "email" })}
        {box("website", "Website", { placeholder: "https://" })}
      </div>
      <div className="field">
        <label htmlFor={`${id}-price`}>Price notes</label>
        <textarea id={`${id}-price`} name="price" rows={2} maxLength={1000} defaultValue={vendor?.price ?? ""} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-send`}>What to send them</label>
        <textarea id={`${id}-send`} name="send" rows={2} maxLength={1000} defaultValue={vendor?.send ?? ""} placeholder="The files and details they need to start" />
      </div>
      <LocationTicks legend="Who can use them" hint="Leave them all blank for every location." locations={locations} chosen={splitList(vendor?.locations ?? "")} />
    </>
  );
}

export default async function VendorsPage({ searchParams }: Props) {
  const viewer = await requireViewer();
  const [params, settings, records] = await Promise.all([searchParams, getSettings(), getRecords()]);
  const hq = can(viewer, "hq") && recordsEnabled();
  const active = activeLocations(settings);
  const vendors = records.vendors
    .filter((v) => can(viewer, "allLocations") || isForLocations(v.locations, viewer.location))
    .sort((a, b) => a.what.localeCompare(b.what) || a.name.localeCompare(b.name));

  return (
    <div className="wrap narrow">
      <div className="page-head">
        <h1>Vendors</h1>
        <p>Approved shops for wraps, signs and print, what they charge, and what to send them so the first proof is right.</p>
      </div>
      <Notice notice={params.notice} error={params.error} />
      {hq && (
        <details className="edit-panel" key={`add-${vendors.length}`}>
          <summary>Add a vendor</summary>
          <SaveForm action={saveVendorAction}>
            <VendorFields id="new" locations={active} />
            <button type="submit" className="button gold">
              Add it
            </button>
          </SaveForm>
        </details>
      )}
      {vendors.length === 0 ? (
        <p className="muted">No vendors listed yet.</p>
      ) : (
        <ul className="record-list">
          {vendors.map((v) => (
            <li key={v.ref}>
              <div className="record">
                <span className="person">
                  <strong>{v.name}</strong>
                  <span className="muted small">
                    {v.what}
                    {can(viewer, "allLocations") && v.locations
                      ? `, for ${splitList(v.locations)
                          .map((l) => findLocation(settings, l)?.displayName ?? l)
                          .join(", ")}`
                      : ""}
                  </span>
                  <span>
                    {[
                      v.contact && <span key="c">{v.contact}</span>,
                      v.phone && (
                        <a key="p" href={`tel:${v.phone.replace(/[^\d+]/g, "")}`}>
                          {v.phone}
                        </a>
                      ),
                      v.email && (
                        <a key="e" href={`mailto:${v.email}`}>
                          {v.email}
                        </a>
                      ),
                      v.website && (
                        <a key="w" href={v.website} target="_blank" rel="noreferrer">
                          Website
                        </a>
                      ),
                    ]
                      .filter(Boolean)
                      .map((x, i) => (
                        <span key={i}>
                          {i ? " · " : ""}
                          {x}
                        </span>
                      ))}
                  </span>
                  {v.price && (
                    <span className="record-text">
                      <strong>Price:</strong> {v.price}
                    </span>
                  )}
                  {v.send && (
                    <span className="record-text">
                      <strong>Send them:</strong> {v.send}
                    </span>
                  )}
                </span>
              </div>
              {hq && (
                <details className="edit-row">
                  <summary>
                    Edit<span className="visually-hidden"> {v.name}</span>
                  </summary>
                  <SaveForm action={saveVendorAction}>
                    <input type="hidden" name="id" value={v.id} />
                    <input type="hidden" name="ref" value={v.ref} />
                    <VendorFields id={v.id} vendor={v} locations={active} />
                    <button type="submit" className="button">
                      Save
                    </button>
                  </SaveForm>
                  <form action={removeVendorAction} className="remove-form">
                    <input type="hidden" name="id" value={v.id} />
                    <ConfirmButton className="link-button danger" message={`Remove ${v.name}?`}>
                      Remove it
                    </ConfirmButton>
                  </form>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
