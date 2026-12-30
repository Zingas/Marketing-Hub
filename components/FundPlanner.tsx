"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { asksFor, PIECE_NAMES } from "@/lib/creative";
import { formatPlanDate } from "@/lib/dates";
import { BILLING, checkPlan, chosenTotals, FUND_KINDS, monthMinimum, optionStatus, readItem, type PeriodCheck, type Rule, type StepDown } from "@/lib/fund";
import { formatCents } from "@/lib/money";
import { monthLabel } from "@/lib/months";
import type { Rec } from "@/lib/tables";
import { ConfirmButton } from "./ConfirmButton";
import { FundMeter } from "./FundMeter";
import { SaveForm } from "./SaveForm";

type Result = Promise<{ error: string } | void>;

interface Props {
  location: string;
  options: Rec<"fund">[];
  spend: Rec<"spend">[];
  rules: Rule[];
  step: StepDown;
  launch: string;
  territories: number;
  thisMonth: string;
  through: number;
  canEdit: boolean;
  hq: boolean;
  spendHref: string;
  choose: (form: FormData) => Result;
  save: (form: FormData) => Result;
  remove: (form: FormData) => Promise<void>;
  /** Creative asked for on these options. */
  requests: Rec<"requests">[];
  requestsHref: string;
  ask: (form: FormData) => Result;
}

/** The list of options with a checkbox each. The totals move as soon as a box is checked. */
export function FundPlanner(props: Props) {
  const { location, options, spend, rules, step, launch, territories, thisMonth, through, canEdit, hq, spendHref, choose, save, remove, requests, requestsHref, ask } = props;
  const [shown, flip] = useOptimistic(options, (list, change: { id: string; chosen: string }) => list.map((o) => (o.id === change.id ? { ...o, chosen: change.chosen } : o)));
  const [, start] = useTransition();
  const [problem, setProblem] = useState("");

  const items = shown.map((r) => readItem(r, launch));
  const checks = checkPlan({ launch, territories, rules, step, items, spend, thisMonth, through });
  const totals = chosenTotals(items, checks);
  const signed = items.filter((i) => i.signed);

  const toggle = (id: string, chosen: boolean) => {
    const form = new FormData();
    form.set("id", id);
    form.set("location", location);
    form.set("chosen", chosen ? "yes" : "");
    setProblem("");
    start(async () => {
      flip({ id, chosen: chosen ? "yes" : "" });
      const result = await choose(form);
      if (result?.error) setProblem(result.error);
    });
  };

  return (
    <>
      <section className="fund-tally" aria-label="Your total">
        <div className="fund-total" aria-live="polite">
          <strong>{formatCents(totals.total)}</strong>
          <span>
            {totals.count} of {items.length} {items.length === 1 ? "option" : "options"} chosen
          </span>
          {signed.length > 0 && (
            <span>
              {formatCents(signed.reduce((n, i) => n + i.total, 0))} of it has a signed agreement.
            </span>
          )}
          {totals.notCounted > 0 && <span>{formatCents(totals.notCounted)} of it doesn&rsquo;t count toward the minimum.</span>}
          {totals.outside > 0 && <span>{formatCents(totals.outside)} of it falls outside the months below.</span>}
        </div>
        <div className="fund-checks">
          {checks.map((c) => (
            <Period key={c.rule.id} check={c} spendHref={spendHref} />
          ))}
        </div>
      </section>

      <h2 className="list-title">
        What you&rsquo;ve looked at <span className="count">{items.length || ""}</span>
      </h2>
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      {shown.length === 0 ? (
        <p className="muted">Nothing here yet. {canEdit ? "Add the first sponsorship, magazine or event you're considering." : ""}</p>
      ) : (
        <ul className="fund-list">
          {shown.map((o, i) => (
            <li key={o.id} className={o.chosen === "yes" ? "chosen" : undefined}>
              <div className="fund-row">
                <label>
                  <input type="checkbox" checked={o.chosen === "yes"} disabled={!canEdit || Boolean(o.signedOn && o.chosen === "yes")} onChange={(e) => toggle(o.id, e.target.checked)} />
                  <span>
                    <strong>{o.name}</strong> <span className={`pill${o.chosen !== "yes" ? "" : o.signedOn ? " open" : " pre-launch"}`}>{optionStatus(o)}</span>
                    <span className="muted small">
                      {o.kind}
                      {o.start ? `, from ${formatPlanDate(o.start)}` : launch ? ", no date yet, so counted from launch" : ""}
                    </span>
                  </span>
                </label>
                <span className="fund-cost">
                  <strong>{formatCents(items[i].total)}</strong>
                  {o.billing === "Every month" && (
                    <span className="muted small">
                      {formatCents(items[i].total / Math.max(1, Number(o.months) || 1))} a month for {o.months || 1}
                    </span>
                  )}
                </span>
              </div>
              {(o.signedOn || o.agreement || o.note || o.contact || o.hqNote || o.counts === "no") && (
                <div className="fund-notes">
                  {o.counts === "no" && <p className="pill">Doesn&rsquo;t count toward the minimum</p>}
                  {(o.signedOn || o.agreement) && (
                    <p className="small">
                      {o.signedOn && `Signed ${formatPlanDate(o.signedOn)}. `}
                      {o.agreement && (
                        <a href={o.agreement} target="_blank" rel="noreferrer">
                          Open the agreement
                        </a>
                      )}
                    </p>
                  )}
                  {o.note && <p>{o.note}</p>}
                  {o.contact && <p className="muted small">Contact: {o.contact}</p>}
                  {o.hqNote && (
                    <p>
                      <strong>From HQ:</strong> {o.hqNote}
                    </p>
                  )}
                </div>
              )}
              {asksFor(requests, o.id).length > 0 && (
                <ul className="fund-asks">
                  {asksFor(requests, o.id).map((r) => (
                    <li key={r.id}>
                      <Link href={`${requestsHref}#${r.id}`}>{r.title}</Link>{" "}
                      <span className="muted small">
                        {r.status}
                        {r.neededBy ? `, needed by ${formatPlanDate(r.neededBy)}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {canEdit && (
                <details className="edit-row" key={`ask-${asksFor(requests, o.id).length}`}>
                  <summary>
                    Ask for creative<span className="visually-hidden"> for {o.name}</span>
                  </summary>
                  <SaveForm action={ask}>
                    <input type="hidden" name="id" value={o.id} />
                    <input type="hidden" name="location" value={location} />
                    <CreativeFields id={`ask-${o.id}`} />
                    <button type="submit" className="button">
                      Send it to the marketing team
                    </button>
                  </SaveForm>
                </details>
              )}
              {canEdit && (
                <details className="edit-row">
                  <summary>
                    Edit<span className="visually-hidden"> {o.name}</span>
                  </summary>
                  <SaveForm action={save} key={o.ref}>
                    <input type="hidden" name="id" value={o.id} />
                    <input type="hidden" name="ref" value={o.ref} />
                    <input type="hidden" name="location" value={location} />
                    <ItemFields id={o.id} item={o} hq={hq} />
                    <button type="submit" className="button">
                      Save
                    </button>
                  </SaveForm>
                  <form action={remove} className="remove-form">
                    <input type="hidden" name="id" value={o.id} />
                    <input type="hidden" name="location" value={location} />
                    <ConfirmButton className="link-button danger" message={`Remove ${o.name} from the list?`}>
                      Remove it
                    </ConfirmButton>
                  </form>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Period({ check, spendHref }: { check: PeriodCheck; spendHref: string }) {
  const { rule, months, minimum, planned } = check;
  if (!months.length) return null;
  const range = `${monthLabel(months[0].month)} to ${monthLabel(months[months.length - 1].month)}`;
  if (rule.basis === "period") {
    return (
      <section className="fund-period">
        <h3>{rule.name}</h3>
        <p className="muted small">{range}</p>
        {minimum.local > 0 && <FundMeter label="Local marketing" value={planned.local} minimum={minimum.local} word="chosen" />}
        {minimum.total > minimum.local && <FundMeter label="With paid media" value={planned.total} minimum={minimum.total} word="planned" />}
      </section>
    );
  }
  const met = months.filter((m) => m.paidPlanned + m.localPlanned >= monthMinimum(check, m)).length;
  return (
    <section className="fund-period">
      <h3>{rule.name}</h3>
      <p className="muted small">{range}</p>
      <p>
        <strong>
          {met} of {months.length}
        </strong>{" "}
        {months.length === 1 ? "month has" : "months have"} at least {formatCents(minimum.total)} planned, counting paid media.
      </p>
      {rule.percent > 0 && <p className="muted small">The minimum is {rule.percent}% of net revenue when that comes to more.</p>}
      <Link href={spendHref}>See it month by month</Link>
    </section>
  );
}

/** What the marketing team needs to know to make a piece. */
function CreativeFields({ id }: { id: string }) {
  return (
    <>
      <div className="field-row">
        <div className="field">
          <label htmlFor={`${id}-piece`}>What you need</label>
          <select id={`${id}-piece`} name="piece">
            {PIECE_NAMES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-by`}>Needed by</label>
          <input id={`${id}-by`} name="neededBy" type="date" required />
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor={`${id}-size`}>Size or specs (optional)</label>
          <input id={`${id}-size`} name="size" maxLength={300} placeholder="Half page, 7.5 by 4.9 inches, PDF" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-quantity`}>How many to print (optional)</label>
          <input id={`${id}-quantity`} name="quantity" maxLength={60} autoComplete="off" />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-words`}>What it should say or show (optional)</label>
        <textarea id={`${id}-words`} name="words" rows={3} maxLength={2000} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-link`}>Link to their spec sheet (optional)</label>
        <input id={`${id}-link`} name="link" maxLength={500} placeholder="https://" autoComplete="off" />
      </div>
    </>
  );
}

/** The boxes for one option, shared by the add and edit forms. */
export function ItemFields({ id, item, hq }: { id: string; item?: Rec<"fund">; hq: boolean }) {
  const [billing, setBilling] = useState(item?.billing || BILLING[0]);
  return (
    <>
      <div className="field-row">
        <div className="field">
          <label htmlFor={`${id}-name`}>What it is</label>
          <input id={`${id}-name`} name="name" required maxLength={120} defaultValue={item?.name ?? ""} placeholder="High school football program" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-kind`}>Kind</label>
          <select id={`${id}-kind`} name="kind" defaultValue={item?.kind || FUND_KINDS[0]}>
            {FUND_KINDS.map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="field-row three">
        <div className="field">
          <label htmlFor={`${id}-cost`}>{billing === "Every month" ? "Cost each month" : "Cost"}</label>
          <input id={`${id}-cost`} name="cost" required inputMode="decimal" defaultValue={item?.cost ?? ""} placeholder="$1,200" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-billing`}>How it&rsquo;s paid</label>
          <select id={`${id}-billing`} name="billing" value={billing} onChange={(e) => setBilling(e.target.value)}>
            {BILLING.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </div>
        {billing === "Every month" && (
          <div className="field">
            <label htmlFor={`${id}-months`}>For how many months</label>
            <input id={`${id}-months`} name="months" required type="number" min={1} max={60} defaultValue={item?.months || ""} />
          </div>
        )}
        <div className="field">
          <label htmlFor={`${id}-start`}>When it starts (optional)</label>
          <input id={`${id}-start`} name="start" type="date" defaultValue={item?.start ?? ""} />
        </div>
      </div>
      <div className="field-row">
        <div className="field">
          <label htmlFor={`${id}-signed`}>Agreement signed on (optional)</label>
          <input id={`${id}-signed`} name="signedOn" type="date" defaultValue={item?.signedOn ?? ""} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-agreement`}>Link to the agreement (optional)</label>
          <input id={`${id}-agreement`} name="agreement" maxLength={500} defaultValue={item?.agreement ?? ""} placeholder="A Drive link" autoComplete="off" />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-contact`}>Contact (optional)</label>
        <input id={`${id}-contact`} name="contact" maxLength={200} defaultValue={item?.contact ?? ""} placeholder="Name, phone or email" autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor={`${id}-note`}>Notes (optional)</label>
        <textarea id={`${id}-note`} name="note" rows={2} maxLength={1000} defaultValue={item?.note ?? ""} placeholder="What you'd get, deadlines, who recommended it" />
      </div>
      {hq && (
        <>
          <label className="choice">
            <input type="checkbox" name="counts" value="no" defaultChecked={item?.counts === "no"} /> Don&rsquo;t count this toward the minimum
          </label>
          <div className="field">
            <label htmlFor={`${id}-hq`}>Note to the location (optional)</label>
            <textarea id={`${id}-hq`} name="hqNote" rows={2} maxLength={1000} defaultValue={item?.hqNote ?? ""} />
          </div>
        </>
      )}
    </>
  );
}
