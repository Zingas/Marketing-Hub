import Link from "next/link";
import type { MoneyPlan } from "@/lib/fund";
import { locationHref } from "@/lib/locations";
import { can } from "@/lib/permissions";
import type { HubLocation, Viewer } from "@/lib/types";

/** Says what's still missing before the hub can check a location against its minimum. */
export function MoneySetup({ viewer, place, plan }: { viewer: Viewer; place: HubLocation; plan: MoneyPlan }) {
  const hq = can(viewer, "hq");
  const missing = [
    !plan.rules.length && (hq ? <Link href="/admin/minimums">Enter the franchise agreement&rsquo;s minimums</Link> : "the franchise agreement's minimums"),
    !plan.launch && (hq ? <Link href={locationHref(place.name)}>Set the launch date</Link> : "your launch date"),
    hq && !plan.territories && <Link href={locationHref(place.name)}>Set how many territories they bought (counted as one for now)</Link>,
  ].filter(Boolean);
  if (!missing.length) {
    return (
      <p className="hint spaced">
        Minimums are for {plan.territories || 1} {plan.territories > 1 ? "territories" : "territory"}, set by HQ from the franchise agreement.
      </p>
    );
  }
  return hq ? (
    <div className="setup-note">
      <p>To check {place.displayName} against its minimum:</p>
      <ul>
        {missing.map((m, i) => (
          <li key={i}>{m}</li>
        ))}
      </ul>
    </div>
  ) : (
    <p className="setup-note">
      HQ still has to add {missing.map((m, i) => (i ? <> and {m}</> : m))}. You can build your list now, and the check against your minimum shows up once that&rsquo;s in.
    </p>
  );
}
