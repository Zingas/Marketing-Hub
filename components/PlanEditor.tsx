import { planAction, removePlanAction } from "@/app/(hub)/admin/locations/actions";
import { formatPlanDate } from "@/lib/dates";
import type { PlanItem } from "@/lib/types";
import { ConfirmButton } from "./ConfirmButton";
import { SaveForm } from "./SaveForm";

interface Plan {
  stats: PlanItem[];
  milestones: PlanItem[];
  phases: PlanItem[];
}

const KINDS = [
  {
    key: "stats",
    kind: "stat",
    heading: "Numbers",
    help: "The tiles at the top of their page. The first four show.",
    add: "Add a number",
  },
  {
    key: "milestones",
    kind: "milestone",
    heading: "Milestones",
    help: "Dates listed under “Coming up”.",
    add: "Add a milestone",
  },
  {
    key: "phases",
    kind: "phase",
    heading: "Phases",
    help: "The year-one bar. Each phase runs until the next one starts, and the last one only marks where the bar ends, so add at least two.",
    add: "Add a phase",
  },
] as const;

function Fields({ location, kind, item, id }: { location: string; kind: PlanItem["kind"]; item?: PlanItem; id: string }) {
  return (
    <>
      <input type="hidden" name="location" value={location} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="ref" value={item?.ref ?? ""} />
      {kind === "stat" ? (
        <div className="field-row three">
          <div className="field">
            <label htmlFor={`${id}-value`}>Number</label>
            <input id={`${id}-value`} name="value" required maxLength={40} defaultValue={item?.value ?? ""} placeholder="$60,000" autoComplete="off" />
          </div>
          <div className="field">
            <label htmlFor={`${id}-label`}>What it is</label>
            <input id={`${id}-label`} name="label" required maxLength={160} defaultValue={item?.label ?? ""} placeholder="Launch budget" autoComplete="off" />
          </div>
          <div className="field">
            <label htmlFor={`${id}-note`}>Note (optional)</label>
            <input id={`${id}-note`} name="note" maxLength={120} defaultValue={item?.note ?? ""} placeholder="February through May" autoComplete="off" />
          </div>
        </div>
      ) : (
        <div className="field-row date-first">
          <div className="field">
            <label htmlFor={`${id}-date`}>{kind === "phase" ? "Starts" : "Date"}</label>
            <input id={`${id}-date`} name="date" type="date" required defaultValue={item?.date ?? ""} />
          </div>
          <div className="field">
            <label htmlFor={`${id}-label`}>{kind === "phase" ? "Phase" : "What happens"}</label>
            <input
              id={`${id}-label`}
              name="label"
              required
              maxLength={160}
              defaultValue={item?.label ?? ""}
              placeholder={kind === "phase" ? "Launch window" : "Paid media goes live."}
              autoComplete="off"
            />
          </div>
        </div>
      )}
    </>
  );
}

/** The numbers, dates and phases on a location's page. */
export function PlanEditor({ location, plan }: { location: string; plan: Plan }) {
  return (
    <section className="ov-card" id="plan" aria-labelledby="plan-heading">
      <h2 id="plan-heading">Plan numbers and dates</h2>
      {KINDS.map(({ key, kind, heading, help, add }) => (
        <div key={key} className="plan-group">
          <h3 className="ov-sub">{heading}</h3>
          <p className="muted small">{help}</p>
          <ul className="record-list compact">
            {plan[key].map((item) => (
              <li key={item.ref}>
                <div className="record">
                  <span className="plan-key">{kind === "stat" ? item.value : item.date ? formatPlanDate(item.date) : "No date"}</span>
                  <span className="person">
                    <span>{item.label}</span>
                    {item.note && <span className="muted small">{item.note}</span>}
                  </span>
                </div>
                <details className="edit-row">
                  <summary>
                    Edit<span className="visually-hidden"> {item.label}</span>
                  </summary>
                  <SaveForm action={planAction}>
                    <Fields location={location} kind={kind} item={item} id={item.ref} />
                    <button type="submit" className="button small">
                      Save
                    </button>
                  </SaveForm>
                  <form action={removePlanAction} className="remove-form">
                    <input type="hidden" name="location" value={location} />
                    <input type="hidden" name="ref" value={item.ref} />
                    <ConfirmButton className="link-button danger" message={`Remove "${item.label}" from the plan?`}>
                      Remove
                    </ConfirmButton>
                  </form>
                </details>
              </li>
            ))}
          </ul>
          <details className="edit-row add-row" key={`add-${plan[key].length}`}>
            <summary>{add}</summary>
            <SaveForm action={planAction}>
              <Fields location={location} kind={kind} id={`new-${kind}`} />
              <button type="submit" className="button small">
                {add}
              </button>
            </SaveForm>
          </details>
        </div>
      ))}
    </section>
  );
}
