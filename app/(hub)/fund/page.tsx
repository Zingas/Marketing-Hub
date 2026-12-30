import type { Metadata } from "next";
import Link from "next/link";
import { FundPlanner, ItemFields } from "@/components/FundPlanner";
import { LocationPicker } from "@/components/LocationPicker";
import { MoneySetup } from "@/components/MoneySetup";
import { NoPlace } from "@/components/NoPlace";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { chosenTotals, currentCheck, moneyPlan } from "@/lib/fund";
import { activeLocations } from "@/lib/locations";
import { formatCents } from "@/lib/money";
import { currentMonth } from "@/lib/months";
import { can } from "@/lib/permissions";
import { openPlace, sameName, withLocation } from "@/lib/place";
import { getRecords, recordsEnabled } from "@/lib/records";
import { askCreativeAction, chooseAction, removeItemAction, saveItemAction } from "./actions";

export const metadata: Metadata = { title: "Go-to-market fund" };

type Props = { searchParams: Promise<{ location?: string; notice?: string; error?: string }> };

export default async function FundPage({ searchParams }: Props) {
  const params = await searchParams;
  const { viewer, settings, place, canSwitch, href } = await openPlace("money", params.location);
  const records = await getRecords();
  const now = currentMonth();
  const plan = place ? moneyPlan(records, place, now) : null;
  const canEdit = can(viewer, "moneyEdit") && recordsEnabled();
  const hq = can(viewer, "hq");

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>Go-to-market fund</h1>
        <p>List every sponsorship, magazine and event you&rsquo;ve looked at and what it costs. Go through it with HQ before you launch and check the ones you choose. You can ask for the ad, sign or print piece each one needs right here. The total shows whether you&rsquo;re meeting your franchise agreement&rsquo;s minimum.</p>
      </div>
      <Notice notice={params.notice} error={params.error} />
      {canSwitch && place && (
        <div className="toolbar">
          <h2 className="list-title">{place.displayName}</h2>
          <LocationPicker action="/fund" locations={activeLocations(settings)} current={place.name} />
        </div>
      )}

      {!place || !plan ? (
        <NoPlace viewer={viewer} />
      ) : (
        <>
          <MoneySetup viewer={viewer} place={place} plan={plan} />
          <FundPlanner
            key={place.name}
            location={place.name}
            options={plan.options}
            spend={plan.spend}
            rules={plan.rules}
            step={plan.step}
            launch={plan.launch}
            territories={plan.territories}
            thisMonth={now}
            through={plan.through}
            canEdit={canEdit}
            hq={hq}
            spendHref={href("/spend")}
            choose={chooseAction}
            save={saveItemAction}
            remove={removeItemAction}
            requests={records.requests.filter((r) => r.fund && sameName(r.location, place.name))}
            requestsHref={href("/requests")}
            ask={askCreativeAction}
          />
          {canEdit && (
            <details className="edit-panel" key={`add-${place.name}-${plan.options.length}`} open={plan.options.length === 0}>
              <summary>Add an option</summary>
              <SaveForm action={saveItemAction}>
                <input type="hidden" name="location" value={place.name} />
                <ItemFields id="new" hq={hq} />
                <label className="choice">
                  <input type="checkbox" name="chosen" value="yes" /> We&rsquo;ve already decided to do this one
                </label>
                <button type="submit" className="button gold">
                  Add it
                </button>
              </SaveForm>
            </details>
          )}
          <p className="hint spaced">
            Paid media (Meta, Google and streaming ads) isn&rsquo;t listed here. HQ plans it on <Link href={href("/spend")}>Spend against plan</Link>, and it counts toward the total minimum above.
          </p>
        </>
      )}

      {canSwitch && settings.locations.length > 0 && (
        <section className="ov-card" aria-labelledby="every-heading">
          <h2 id="every-heading">Every location</h2>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Location</th>
                  <th scope="col" className="num">
                    Options
                  </th>
                  <th scope="col" className="num">
                    Chosen
                  </th>
                  <th scope="col">Local minimum</th>
                </tr>
              </thead>
              <tbody>
                {activeLocations(settings).map((l) => {
                  const p = moneyPlan(records, l, now);
                  const t = chosenTotals(p.items, p.checks);
                  const c = currentCheck(p.checks, now);
                  const short = c && c.rule.basis === "period" && c.minimum.local > 0 ? c.minimum.local - c.planned.local : null;
                  return (
                    <tr key={l.name}>
                      <th scope="row">
                        <Link href={withLocation("/fund", l.name)}>{l.displayName}</Link>
                      </th>
                      <td className="num">{p.items.length}</td>
                      <td className="num">{formatCents(t.total)}</td>
                      <td>{!l.launchDate ? "No launch date" : short === null ? "None set for this stretch" : short > 0 ? <span className="warn">{formatCents(short)} to go</span> : "Met"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
