import type { Metadata } from "next";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { forTerritories, readRules, readStepDown, type Rule } from "@/lib/fund";
import { formatCents } from "@/lib/money";
import { getRecords, recordsEnabled } from "@/lib/records";
import { requireAdmin } from "@/lib/session";
import type { Rec } from "@/lib/tables";
import { pasteRulesAction, removeRuleAction, saveRuleAction, saveStepAction } from "./actions";

export const metadata: Metadata = { title: "Franchise minimums" };

type Props = { searchParams: Promise<{ notice?: string; error?: string }> };

const monthName = (n: number) => (n === 0 ? "the month before launch" : n === 1 ? "the launch month" : `month ${n}`);

function when(rule: Rule) {
  if (rule.to === null) return `From ${monthName(rule.from)} on`;
  return rule.from === rule.to ? `In ${monthName(rule.from)}` : `From ${monthName(rule.from)} through ${monthName(rule.to)}`;
}

function RuleFields({ id, rule }: { id: string; rule?: Rec<"rules"> }) {
  return (
    <>
      <div className="field-row three">
        <div className="field">
          <label htmlFor={`${id}-name`}>Name</label>
          <input id={`${id}-name`} name="name" required maxLength={80} defaultValue={rule?.name ?? ""} placeholder="Launch window" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-from`}>First month</label>
          <input id={`${id}-from`} name="from" required inputMode="numeric" defaultValue={rule?.from ?? ""} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-to`}>Last month</label>
          <input id={`${id}-to`} name="to" inputMode="numeric" defaultValue={rule?.to ?? ""} placeholder="Blank for no end" autoComplete="off" />
        </div>
      </div>
      <p className="hint">Count from launch. The launch month is 1 and the month before is 0. A launch after the 15th counts from the next month.</p>
      <div className="field">
        <label htmlFor={`${id}-basis`}>The minimum is for</label>
        <select id={`${id}-basis`} name="basis" defaultValue={rule?.basis || "period"}>
          <option value="period">The whole stretch together</option>
          <option value="month">Each month</option>
        </select>
      </div>
      <div className="field-row three">
        <div className="field">
          <label htmlFor={`${id}-digital`}>Paid media</label>
          <input id={`${id}-digital`} name="digital" inputMode="decimal" defaultValue={rule?.digital ?? ""} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-local`}>Local marketing</label>
          <input id={`${id}-local`} name="local" inputMode="decimal" defaultValue={rule?.local ?? ""} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-total`}>Total</label>
          <input id={`${id}-total`} name="total" inputMode="decimal" defaultValue={rule?.total ?? ""} placeholder="Blank adds the two" autoComplete="off" />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-percent`}>Or this percent of net revenue, when that&rsquo;s more</label>
        <input id={`${id}-percent`} name="percent" inputMode="decimal" defaultValue={rule?.percent ?? ""} autoComplete="off" />
      </div>
    </>
  );
}

export default async function MinimumsPage({ searchParams }: Props) {
  await requireAdmin();
  const [params, records] = await Promise.all([searchParams, getRecords()]);
  const rules = readRules(records.rules);
  const step = readStepDown(records.options);
  const stepSet = records.options.some((o) => o.id === "territory.second" && o.value);

  return (
    <div className="wrap narrow">
      <div className="page-head">
        <h1>Franchise minimums</h1>
        <p>The least Zinga&rsquo;s asks each location to spend on marketing. Enter it for one territory. The fund and spend pages use each location&rsquo;s own launch date and number of territories.</p>
      </div>
      <Notice notice={params.notice} error={params.error} />
      {!recordsEnabled() && <p className="notice error">There&rsquo;s nowhere to save these yet. See README → Private records.</p>}

      {rules.length > 0 ? (
        <>
          <div className="table-wrap">
            <table className="data-table">
              <caption>What that comes to by number of territories</caption>
              <thead>
                <tr>
                  <th scope="col">Stretch</th>
                  {[1, 2, 3].map((n) => (
                    <th key={n} scope="col" className="num">
                      {n} {n === 1 ? "territory" : "territories"}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rules.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      {r.name}
                      <span className="muted small">
                        {when(r)}
                        {r.percent ? `, or ${r.percent}% of net revenue` : ""}
                      </span>
                    </th>
                    {[1, 2, 3].map((n) => (
                      <td key={n} className="num">
                        {formatCents(forTerritories(r.total, n, step))}
                        <span className="muted small">
                          {r.basis === "month" ? "a month" : r.local ? `${formatCents(forTerritories(r.local, n, step))} of it local` : "in all"}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="record-list">
            {rules.map((r) => {
              const saved = records.rules.find((x) => x.id === r.id)!;
              return (
                <li key={saved.ref}>
                  <div className="record">
                    <span className="person">
                      <strong>{r.name}</strong>
                      <span className="muted small">{when(r)}</span>
                    </span>
                  </div>
                  <details className="edit-row">
                    <summary>
                      Edit<span className="visually-hidden"> {r.name}</span>
                    </summary>
                    <SaveForm action={saveRuleAction}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="ref" value={saved.ref} />
                      <RuleFields id={r.id} rule={saved} />
                      <button type="submit" className="button">
                        Save
                      </button>
                    </SaveForm>
                    <form action={removeRuleAction} className="remove-form">
                      <input type="hidden" name="id" value={r.id} />
                      <ConfirmButton className="link-button danger" message={`Remove ${r.name}? Locations stop being checked against it.`}>
                        Remove it
                      </ConfirmButton>
                    </form>
                  </details>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <p className="muted">Nothing entered yet, so the go-to-market fund adds up what each location chose but can&rsquo;t say whether it&rsquo;s enough.</p>
      )}

      <details className="edit-panel" key={`add-${rules.length}`}>
        <summary>Add a minimum</summary>
        <SaveForm action={saveRuleAction}>
          <RuleFields id="new" />
          <button type="submit" className="button gold">
            Add it
          </button>
        </SaveForm>
      </details>

      <details className="edit-panel" key={`paste-${records.rules.map((r) => r.ref).join()}`}>
        <summary>Paste them all at once</summary>
        <SaveForm action={pasteRulesAction}>
          <div className="field">
            <label htmlFor="rows">One minimum on each line</label>
            <textarea
              id="rows"
              name="rows"
              rows={7}
              required
              spellCheck={false}
              className="code"
              placeholder={"Launch window | 0 | 3 | period | 14000 | 10800 | 24800 |\nMonths 4 to 12 | 4 | 12 | month | | | 4000 | 8\nSecond territory | 40\nEach territory after | 20"}
            />
            <p className="hint">Name, first month, last month, &ldquo;period&rdquo; or &ldquo;month&rdquo;, paid media, local marketing, total, percent of net revenue. This replaces what&rsquo;s here now.</p>
          </div>
          <button type="submit" className="button">
            Replace the minimums
          </button>
        </SaveForm>
      </details>

      <section className="ov-card" aria-labelledby="step-heading">
        <h2 id="step-heading">More than one territory</h2>
        <p className="muted">How much each extra territory adds, as a percent of the first.{stepSet ? "" : " Until you set this, every territory counts in full."}</p>
        <SaveForm action={saveStepAction} key={`${step.second}-${step.more}`}>
          <div className="field-row">
            <div className="field">
              <label htmlFor="second">Second territory</label>
              <input id="second" name="second" inputMode="decimal" defaultValue={step.second} autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="more">Each one after that</label>
              <input id="more" name="more" inputMode="decimal" defaultValue={step.more} autoComplete="off" />
            </div>
          </div>
          <button type="submit" className="button">
            Save
          </button>
        </SaveForm>
        <p className="hint">The percent of net revenue isn&rsquo;t reduced for extra territories.</p>
      </section>
    </div>
  );
}
