import type { HubLocation } from "@/lib/types";

interface Props {
  action: string;
  locations: HubLocation[];
  current: string;
  /** Other parts of the address to keep, like the month. */
  keep?: Record<string, string>;
  /** Adds a first choice that covers every location. */
  all?: boolean;
}

/** HQ's way to switch locations on a page about one location. */
export function LocationPicker({ action, locations, current, keep = {}, all }: Props) {
  return (
    <form action={action} className="location-picker">
      {Object.entries(keep).map(([name, value]) => (value ? <input key={name} type="hidden" name={name} value={value} /> : null))}
      <label htmlFor="pick-location">Location</label>
      <select id="pick-location" name="location" defaultValue={current} key={current}>
        {all && <option value="">Every location</option>}
        {locations.map((l) => (
          <option key={l.name} value={l.name}>
            {l.displayName}
          </option>
        ))}
      </select>
      <button type="submit" className="button secondary">
        Show
      </button>
    </form>
  );
}
