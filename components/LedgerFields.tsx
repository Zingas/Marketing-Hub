"use client";

import { useState } from "react";
import type { Rec } from "@/lib/tables";

/** The boxes for one line of the shared fund. Money out isn't tied to a location. */
export function LedgerFields({ id, entry, locations, today }: { id: string; entry?: Rec<"ledger">; locations: { name: string; displayName: string }[]; today: string }) {
  const [kind, setKind] = useState(entry?.kind === "Out" ? "Out" : "In");
  return (
    <>
      <fieldset className="field audience">
        <legend>Money</legend>
        <label className="choice">
          <input type="radio" name="kind" value="In" checked={kind === "In"} onChange={() => setKind("In")} /> Paid in by a location
        </label>
        <label className="choice">
          <input type="radio" name="kind" value="Out" checked={kind === "Out"} onChange={() => setKind("Out")} /> Spent from the fund
        </label>
      </fieldset>
      <div className="field-row three">
        {kind === "In" && (
          <div className="field">
            <label htmlFor={`${id}-location`}>Location</label>
            <select id={`${id}-location`} name="location" required defaultValue={entry?.location ?? ""}>
              <option value="">Pick one</option>
              {locations.map((l) => (
                <option key={l.name} value={l.name}>
                  {l.displayName}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor={`${id}-date`}>Date</label>
          <input id={`${id}-date`} name="date" type="date" required defaultValue={entry?.date ?? today} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-amount`}>Amount</label>
          <input id={`${id}-amount`} name="amount" required inputMode="decimal" defaultValue={entry?.amount ?? ""} autoComplete="off" />
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-what`}>{kind === "In" ? "What it was" : "What it paid for"}</label>
        <input id={`${id}-what`} name="what" required maxLength={150} defaultValue={entry?.what ?? ""} placeholder={kind === "In" ? "Fourth quarter contribution" : "Fall photo shoot"} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor={`${id}-note`}>Note (optional)</label>
        <input id={`${id}-note`} name="note" maxLength={500} defaultValue={entry?.note ?? ""} autoComplete="off" />
        <p className="hint">{kind === "In" ? "Only HQ and this location see it." : "Every owner can read this."}</p>
      </div>
    </>
  );
}
