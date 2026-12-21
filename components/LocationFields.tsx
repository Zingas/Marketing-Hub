import type { HubLocation } from "@/lib/types";

/** The editable details of a location, shared by the add and edit forms. */
export function LocationFields({ location }: { location?: HubLocation }) {
  return (
    <>
      <div className="field">
        <label htmlFor="displayName">Display name</label>
        <div className="input-prefix">
          <span aria-hidden="true">Hi, Zinga&rsquo;s of</span>
          <input id="displayName" name="displayName" maxLength={80} defaultValue={location?.displayName ?? ""} placeholder="Vero Beach" />
        </div>
        <p className="hint">What the location&rsquo;s people see when they sign in. Leave it blank to use the location name.</p>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor="launchDate">Launch date</label>
          <input id="launchDate" name="launchDate" type="date" defaultValue={location?.launchDate ?? ""} />
        </div>
        <div className="field">
          <label htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={location?.status ?? "Pre-launch"}>
            <option>Pre-launch</option>
            <option>Open</option>
            <option>Archived</option>
          </select>
        </div>
      </div>
      <div className="field">
        <label htmlFor="territory">Territory</label>
        <input id="territory" name="territory" maxLength={120} defaultValue={location?.territory ?? ""} placeholder="2 territories · 18 ZIPs" />
        <p className="hint">A short line shown under the greeting.</p>
      </div>
    </>
  );
}
