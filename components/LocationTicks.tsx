import type { HubLocation } from "@/lib/types";

/** Checkboxes for which locations something is for. None checked means every location. */
export function LocationTicks({ legend, hint, locations, chosen }: { legend: string; hint: string; locations: HubLocation[]; chosen: string[] }) {
  const picked = new Set(chosen.map((c) => c.toLowerCase()));
  return (
    <fieldset className="field audience">
      <legend>{legend}</legend>
      <div className="location-picks">
        {locations.map((l) => (
          <label key={l.name} className="choice">
            <input type="checkbox" name="locations" value={l.name} defaultChecked={picked.has(l.name.toLowerCase())} /> {l.displayName}
          </label>
        ))}
      </div>
      <p className="hint">{hint}</p>
    </fieldset>
  );
}
