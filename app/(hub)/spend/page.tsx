import type { Metadata } from "next";
import Link from "next/link";
import { LocationPicker } from "@/components/LocationPicker";
import { MoneySetup } from "@/components/MoneySetup";
import { NoPlace } from "@/components/NoPlace";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { SplitCells } from "@/components/SplitCells";
import { expected, LOCAL_PARTS, moneyPlan, monthAt, monthMinimum, PAID_PARTS, PART_LABELS, shortfalls, SPEND_PARTS, type MonthPlan, type PeriodCheck, type SpendPart } from "@/lib/fund";
import { activeLocations } from "@/lib/locations";
import { centsOr0, formatCents } from "@/lib/money";
import { currentMonth, isMonth, monthLabel, nextMonth } from "@/lib/months";
import { can } from "@/lib/permissions";
import { openPlace } from "@/lib/place";
import { getRecords, recordsEnabled } from "@/lib/records";
import { saveSpendAction } from "./actions";

export const metadata: Metadata = { title: "Spend against plan" };

type Props = { searchParams: Promise<{ location?: string; month?: string; notice?: string; error?: string }> };

const amount = (cents: number) => (cents ? formatCents(cents) : "–");
const spent = (m: MonthPlan) => m.paidActual + m.localActual;
const planned = (m: MonthPlan) => m.paidPlanned + m.localPlanned;

function PartField({ part, value }: { part: SpendPart; value?: string }) {
  return (
    <div className="field">
      <label htmlFor={part}>{PART_LABELS[part]}</label>
      <input id={part} name={part} inputMode="decimal" defaultValue={value ?? ""} autoComplete="off" />
    </div>
  );
}

function Verdict({ value, minimum, past }: { value: number; minimum: number; past: boolean }) {
  if (!minimum) return null;
  const short = minimum - value;
  if (short > 0) return <span className="warn">{formatCents(short)} short</span>;
  return <span className="ok">{past ? "Met" : "On track"}</span>;
}

function Stretch({ check, now, over }: { check: PeriodCheck; now: string; over: boolean }) {
  const short = shortfalls(check, now);
  if (!short.length) return <span className="ok">{over ? "Met" : "On track"}</span>;
  return (
    <>
      {short.map((s) => (
        <span key={s.what} className="warn">
          {s.what} is {formatCents(s.cents)} short
        </span>
      ))}
    </>
  );
}

export default async function SpendPage({ searchParams }: Props) {
  const params = await searchParams;
  const { viewer, settings, place, canSwitch, href } = await openPlace("money", params.location);
  const now = currentMonth();
  const plan = place ? moneyPlan(await getRecords(), place, now) : null;
  const canEdit = can(viewer, "moneyEdit") && recordsEnabled();
  const hq = can(viewer, "hq");

  // Months nobody set a minimum for still show, so spending never disappears.
  const checks = plan?.checks.filter((c) => c.months.length) ?? [];
  const covered = new Set(checks.flatMap((c) => c.months.map((m) => m.month)));
  const all = plan?.launch ? Array.from({ length: plan.through + 1 }, (_, n) => monthAt(plan.launch, n)) : [];
  const extra = [...new Set([...(plan?.rules.length ? [] : all), ...(plan?.spend.map((s) => s.month) ?? [])])].filter((m) => isMonth(m) && !covered.has(m)).sort();
  const choices = [...new Set([...all, ...extra, now, nextMonth(now)])].sort();
  const editing = isMonth(params.month) ? params.month : now;
  const saved = plan?.spend.find((s) => s.month === editing);

  const entered = plan ? [...checks.flatMap((c) => c.months), ...extra.map(plan.loose)].filter((m) => m.entered) : [];
  const paidLump = saved?.paidActual && !PAID_PARTS.some((p) => saved[p]) ? saved.paidActual : "";
  const localLump = saved?.localActual && !LOCAL_PARTS.some((p) => saved[p]) ? saved.localActual : "";

  const row = (m: MonthPlan, check: PeriodCheck | null) => {
    const past = m.month < now;
    return (
      <tr key={m.month} className={m.month === now ? "current" : undefined}>
        <th scope="row">
          {canEdit ? <Link href={`${href(`/spend?month=${m.month}`)}#enter`}>{monthLabel(m.month)}</Link> : monthLabel(m.month)}
          {m.month === now && <span className="muted small"> this month</span>}
        </th>
        <td className="num">{amount(m.paidPlanned)}</td>
        <td className="num">{amount(m.localPlanned)}</td>
        <td className="num">{amount(planned(m))}</td>
        <td className="num">{amount(m.paidActual)}</td>
        <td className="num">{amount(m.localActual)}</td>
        <td className="num">{m.entered ? formatCents(spent(m)) : past ? <span className="muted">Not entered</span> : "–"}</td>
        {check?.rule.basis === "month" ? (
          <>
            <td className="num">{formatCents(monthMinimum(check, m))}</td>
            <td>{past && !m.entered ? null : <Verdict value={expected(m, now)} minimum={monthMinimum(check, m)} past={past} />}</td>
          </>
        ) : (
          <td colSpan={2} />
        )}
      </tr>
    );
  };

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>Spend against plan</h1>
        <p>What was planned and what was really spent each month, next to the franchise agreement&rsquo;s minimum.</p>
      </div>
      <Notice notice={params.notice} error={params.error} />
      {canSwitch && place && (
        <div className="toolbar">
          <h2 className="list-title">{place.displayName}</h2>
          <LocationPicker action="/spend" locations={activeLocations(settings)} current={place.name} />
        </div>
      )}
      {!place || !plan ? (
        <NoPlace viewer={viewer} />
      ) : (
        <>
          <MoneySetup viewer={viewer} place={place} plan={plan} />
          {checks.length + extra.length > 0 && (
            <div className="table-wrap">
              <table className="data-table spend-table">
                <thead>
                  <tr>
                    <td rowSpan={2} />
                    <th scope="colgroup" colSpan={3}>
                      Planned
                    </th>
                    <th scope="colgroup" colSpan={3}>
                      Spent
                    </th>
                    <th scope="col" rowSpan={2} className="num">
                      Minimum
                    </th>
                    <th scope="col" rowSpan={2}>
                      Where it stands
                    </th>
                  </tr>
                  <tr>
                    {["Paid media", "Local", "Total", "Paid media", "Local", "Total"].map((h, i) => (
                      <th key={i} scope="col" className="num">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                {checks.map((c) => {
                  const last = c.months[c.months.length - 1];
                  const over = last.month < now;
                  const waiting = c.months.some((m) => m.month < now && !m.entered);
                  return (
                    <tbody key={c.rule.id}>
                      <tr className="group">
                        <th scope="rowgroup" colSpan={9}>
                          {c.rule.name}
                          <span>
                            {c.rule.basis === "period"
                              ? `${formatCents(c.minimum.total)} minimum in all${c.minimum.local ? `, with at least ${formatCents(c.minimum.local)} local` : ""}${c.minimum.digital ? ` and ${formatCents(c.minimum.digital)} paid media` : ""}`
                              : `${formatCents(c.minimum.total)} minimum a month${c.rule.percent ? `, or ${c.rule.percent}% of net revenue when that's more` : ""}`}
                          </span>
                        </th>
                      </tr>
                      {c.months.map((m) => row(m, c))}
                      {c.rule.basis === "period" && (
                        <tr className="sum">
                          <th scope="row">Whole stretch</th>
                          <td className="num">{amount(c.planned.digital)}</td>
                          <td className="num">{amount(c.planned.local)}</td>
                          <td className="num">{amount(c.planned.total)}</td>
                          <td className="num">{amount(c.actual.digital)}</td>
                          <td className="num">{amount(c.actual.local)}</td>
                          <td className="num">{amount(c.actual.total)}</td>
                          <td className="num">{formatCents(c.minimum.total)}</td>
                          <td>{over && waiting ? <span className="muted">Some months aren&rsquo;t entered</span> : <Stretch check={c} now={now} over={over} />}</td>
                        </tr>
                      )}
                    </tbody>
                  );
                })}
                {extra.length > 0 && (
                  <tbody>
                    {checks.length > 0 && (
                      <tr className="group">
                        <th scope="rowgroup" colSpan={9}>
                          Other months
                          <span>No minimum is set for these</span>
                        </th>
                      </tr>
                    )}
                    {extra.map((month) => row(plan.loose(month), null))}
                  </tbody>
                )}
              </table>
            </div>
          )}
          <p className="hint spaced">
            Planned local marketing is what&rsquo;s checked in the <Link href={href("/fund")}>go-to-market fund</Link>. Until a month is over, where it stands uses the plan or what&rsquo;s been spent, whichever is more.
          </p>

          {entered.length > 0 && (
            <section aria-labelledby="split-heading">
              <h2 className="list-title" id="split-heading">
                Where it went
              </h2>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Month</th>
                      {SPEND_PARTS.map((p) => (
                        <th key={p} scope="col" className="num">
                          {PART_LABELS[p]}
                        </th>
                      ))}
                      <th scope="col" className="num">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {entered.map((m) => (
                      <tr key={m.month}>
                        <th scope="row">{monthLabel(m.month)}</th>
                        <SplitCells month={m} />
                        <td className="num">{formatCents(spent(m))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {canEdit && (
            <section className="ov-card" id="enter" aria-labelledby="enter-heading">
              <h2 id="enter-heading">Enter {monthLabel(editing)}</h2>
              <form action="/spend#enter" className="location-picker">
                {canSwitch && <input type="hidden" name="location" value={place.name} />}
                <label htmlFor="pick-month">Another month</label>
                <select id="pick-month" name="month" defaultValue={editing} key={editing}>
                  {choices.map((m) => (
                    <option key={m} value={m}>
                      {monthLabel(m)}
                    </option>
                  ))}
                </select>
                <button type="submit" className="button secondary">
                  Show
                </button>
              </form>
              <SaveForm action={saveSpendAction} key={`${place.name}-${editing}-${saved?.ref}`}>
                <input type="hidden" name="location" value={place.name} />
                <input type="hidden" name="month" value={editing} />
                <input type="hidden" name="ref" value={saved?.ref ?? ""} />
                {hq && (
                  <div className="field">
                    <label htmlFor="paidPlanned">Paid media planned</label>
                    <input id="paidPlanned" name="paidPlanned" inputMode="decimal" defaultValue={saved?.paidPlanned ?? ""} placeholder="$4,000" autoComplete="off" />
                    <p className="hint">Ad spend only: Meta, Google and streaming. Agency and service fees belong in the go-to-market fund.</p>
                  </div>
                )}
                <h3>Paid media spent</h3>
                <div className="field-row three">
                  {PAID_PARTS.map((p) => (
                    <PartField key={p} part={p} value={saved?.[p]} />
                  ))}
                </div>
                <p className="hint">
                  Ad spend only. Put 0 where nothing was spent.
                  {paidLump && ` ${formatCents(centsOr0(paidLump))} is already entered as one amount. Filling in the split replaces it.`}
                </p>
                <h3>Local marketing spent</h3>
                <div className="field-row three">
                  {LOCAL_PARTS.map((p) => (
                    <PartField key={p} part={p} value={saved?.[p]} />
                  ))}
                </div>
                <p className="hint">
                  Agency fees are retainers and management fees for ads, local SEO and the like. Other local is sponsorships, magazines, mail and events.
                  {localLump && ` ${formatCents(centsOr0(localLump))} is already entered as one amount. Filling in the split replaces it.`}
                </p>
                <div className="field">
                  <label htmlFor="revenue">Net revenue (optional)</label>
                  <input id="revenue" name="revenue" inputMode="decimal" defaultValue={saved?.revenue ?? ""} autoComplete="off" />
                </div>
                <div className="field">
                  <label htmlFor="note">Note (optional)</label>
                  <input id="note" name="note" maxLength={500} defaultValue={saved?.note ?? ""} autoComplete="off" />
                </div>
                <button type="submit" className="button gold">
                  Save {monthLabel(editing)}
                </button>
              </SaveForm>
            </section>
          )}
        </>
      )}
    </div>
  );
}
