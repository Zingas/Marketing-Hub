import type { Metadata } from "next";
import { ConfirmButton } from "@/components/ConfirmButton";
import { LedgerFields } from "@/components/LedgerFields";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { formatPlanDate, today } from "@/lib/dates";
import { findLocation } from "@/lib/locations";
import { centsOr0, formatCents } from "@/lib/money";
import { can } from "@/lib/permissions";
import { sameName } from "@/lib/place";
import { getRecords, recordsEnabled } from "@/lib/records";
import { requirePermission } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import type { Rec } from "@/lib/tables";
import { removeEntryAction, saveEntryAction } from "./actions";

export const metadata: Metadata = { title: "Shared marketing fund" };

type Props = { searchParams: Promise<{ notice?: string; error?: string }> };

const sum = (entries: Rec<"ledger">[]) => entries.reduce((n, e) => n + centsOr0(e.amount), 0);
const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 1000) / 10}%` : "0%");

export default async function SharedFundPage({ searchParams }: Props) {
  const viewer = await requirePermission("money");
  const [params, settings, records] = await Promise.all([searchParams, getSettings(), getRecords()]);
  const hq = can(viewer, "hq");
  const entries = [...records.ledger].sort((a, b) => b.date.localeCompare(a.date));
  const paidIn = entries.filter((e) => e.kind !== "Out");
  const paidOut = entries.filter((e) => e.kind === "Out");
  const [inTotal, outTotal] = [sum(paidIn), sum(paidOut)];
  const balance = inTotal - outTotal;
  const name = (l: string) => findLocation(settings, l)?.displayName ?? l;

  // Owners see the balance, what it paid for and their own share. Other locations' shares stay with HQ.
  const mine = paidIn.filter((e) => viewer.location && sameName(e.location, viewer.location));
  const contributors = [...new Set(paidIn.map((e) => e.location))]
    .map((location) => ({ location, total: sum(paidIn.filter((e) => e.location === location)) }))
    .sort((a, b) => b.total - a.total);
  const places = settings.locations.map(({ name, displayName }) => ({ name, displayName }));

  const editRow = (e: Rec<"ledger">) =>
    hq && (
      <details className="edit-row">
        <summary>
          Edit<span className="visually-hidden"> {e.what}</span>
        </summary>
        <SaveForm action={saveEntryAction}>
          <input type="hidden" name="id" value={e.id} />
          <input type="hidden" name="ref" value={e.ref} />
          <LedgerFields id={e.id} entry={e} locations={places} today={today()} />
          <button type="submit" className="button">
            Save
          </button>
        </SaveForm>
        <form action={removeEntryAction} className="remove-form">
          <input type="hidden" name="id" value={e.id} />
          <ConfirmButton className="link-button danger" message={`Remove ${e.what}, ${formatCents(centsOr0(e.amount))}? The balance changes.`}>
            Remove it
          </ConfirmButton>
        </form>
      </details>
    );

  const list = (rows: Rec<"ledger">[], withPlace: boolean) => (
    <ul className="record-list compact">
      {rows.map((e) => (
        <li key={e.ref}>
          <div className="record">
            <span className="person">
              <strong>{withPlace ? `${name(e.location)}, ${e.what}` : e.what}</strong>
              <span className="muted small">{formatPlanDate(e.date)}</span>
              {e.note && <span className="record-text">{e.note}</span>}
            </span>
            <span className="record-meta amount">{formatCents(centsOr0(e.amount))}</span>
          </div>
          {editRow(e)}
        </li>
      ))}
    </ul>
  );

  return (
    <div className="wrap narrow">
      <div className="page-head">
        <h1>Shared marketing fund</h1>
        <p>The fund every location pays into, and what it has paid for. This is separate from your own go-to-market fund.</p>
      </div>
      <Notice notice={params.notice} error={params.error} />

      <ul className="stat-row">
        <li>
          <span className="stat-label">In the fund now</span>
          <strong className={balance < 0 ? "warn" : undefined}>{balance < 0 ? `-${formatCents(-balance)}` : formatCents(balance)}</strong>
          <span className="stat-note">{entries[0] ? `As of ${formatPlanDate(entries[0].date)}` : ""}</span>
        </li>
        <li>
          <span className="stat-label">Paid in</span>
          <strong>{formatCents(inTotal)}</strong>
        </li>
        <li>
          <span className="stat-label">Spent</span>
          <strong>{formatCents(outTotal)}</strong>
        </li>
        {!hq && viewer.location && (
          <li>
            <span className="stat-label">Your share</span>
            <strong>{formatCents(sum(mine))}</strong>
            <span className="stat-note">{share(sum(mine), inTotal)} of what&rsquo;s been paid in</span>
          </li>
        )}
      </ul>

      {hq && recordsEnabled() && (
        <details className="edit-panel" key={`add-${entries.length}`}>
          <summary>Add money in or out</summary>
          <SaveForm action={saveEntryAction}>
            <LedgerFields id="new" locations={places} today={today()} />
            <button type="submit" className="button gold">
              Add it
            </button>
          </SaveForm>
        </details>
      )}

      <h2 className="list-title">What it paid for</h2>
      {paidOut.length ? list(paidOut, false) : <p className="muted">Nothing yet.</p>}

      {hq ? (
        <>
          <h2 className="list-title">Each location&rsquo;s share</h2>
          {contributors.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Location</th>
                    <th scope="col" className="num">
                      Paid in
                    </th>
                    <th scope="col" className="num">
                      Share
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {contributors.map((c) => (
                    <tr key={c.location}>
                      <th scope="row">{name(c.location)}</th>
                      <td className="num">{formatCents(c.total)}</td>
                      <td className="num">{share(c.total, inTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">Nobody has paid in yet.</p>
          )}
          {paidIn.length > 0 && (
            <>
              <h2 className="list-title">Money in</h2>
              {list(paidIn, true)}
            </>
          )}
        </>
      ) : (
        mine.length > 0 && (
          <>
            <h2 className="list-title">What you&rsquo;ve paid in</h2>
            {list(mine, false)}
          </>
        )
      )}
    </div>
  );
}
