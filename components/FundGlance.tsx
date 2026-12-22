import Link from "next/link";
import { chosenTotals, currentCheck, moneyPlan } from "@/lib/fund";
import { formatCents } from "@/lib/money";
import { currentMonth } from "@/lib/months";
import type { Records } from "@/lib/tables";
import type { HubLocation } from "@/lib/types";
import { FundMeter } from "./FundMeter";

/** The go-to-market fund on a location's overview: how much is chosen, and how close it is to the minimum. */
export function FundGlance({ location, records, href }: { location: HubLocation; records: Records; href: string }) {
  const now = currentMonth();
  const plan = moneyPlan(records, location, now);
  const check = currentCheck(plan.checks, now);
  const totals = chosenTotals(plan.items, plan.checks);
  return (
    <section className="ov-card" aria-labelledby="fund-heading">
      <div className="section-head">
        <h2 id="fund-heading">Go-to-market fund</h2>
        <Link href={href}>{plan.items.length ? "Open your fund" : "Start your list"}</Link>
      </div>
      {plan.items.length === 0 ? (
        <p className="muted">List the sponsorships, magazines and events you&rsquo;ve looked at, then check the ones you choose. The hub adds them up against your minimum.</p>
      ) : (
        <p className="muted">
          {totals.count} of {plan.items.length} {plan.items.length === 1 ? "option" : "options"} chosen, {formatCents(totals.total)} in all.
        </p>
      )}
      {check && check.rule.basis === "period" && check.minimum.local > 0 && (
        <FundMeter label={`Local marketing, ${check.rule.name.toLowerCase()}`} value={check.planned.local} minimum={check.minimum.local} word="chosen" />
      )}
    </section>
  );
}
