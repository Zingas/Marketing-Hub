import type { Metadata } from "next";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Notice } from "@/components/Notice";
import { databaseConnected } from "@/lib/db";
import { countRecords, type Count } from "@/lib/move";
import { homeState } from "@/lib/records-home";
import { requireAdmin } from "@/lib/session";
import { SheetWriteError } from "@/lib/sheet-write";
import { moveAction } from "./actions";

export const metadata: Metadata = { title: "Database" };

// The move reads both sheets twice and copies every row.
export const maxDuration = 120;

type Props = { searchParams: Promise<{ notice?: string; error?: string }> };

const count = (n: number) => n.toLocaleString("en-US");

function Counts({ counts, heading }: { counts: Count[]; heading: string }) {
  return (
    <section aria-labelledby="counts-heading">
      <h2 className="ov-sub" id="counts-heading">
        {heading}
      </h2>
      <div className="table-wrap">
        <table className="data-table" aria-labelledby="counts-heading">
          <thead>
            <tr>
              <th scope="col">Records</th>
              <th scope="col">Table</th>
              <th scope="col">Rows</th>
            </tr>
          </thead>
          <tbody>
            {counts.map((c) => (
              <tr key={c.table}>
                <th scope="row">{c.title}</th>
                <td>
                  <code>{c.table}</code>
                </td>
                <td>{count(c.rows)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default async function DatabasePage({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const connected = databaseConnected();
  const { home, since, by } = await homeState();
  let counts: Count[] = [];
  let problem: string | undefined;
  if (connected && home !== "moving") {
    try {
      counts = await countRecords(home);
    } catch (error) {
      console.error("Couldn't count the records:", error);
      problem = error instanceof SheetWriteError ? error.message : `${home === "database" ? "The database" : "Google Sheets"} isn't responding right now. Reload in a minute.`;
    }
  }
  const total = counts.reduce((n, c) => n + c.rows, 0);

  return (
    <div className="wrap narrow">
      <div className="page-head">
        <h1>Database</h1>
        <p>Where the hub keeps scripts, people, locations, budgets, requests and everything else that isn&rsquo;t a file.</p>
      </div>
      <Notice notice={params.notice} error={params.error ?? problem} />

      {!connected && (
        <>
          <p>The hub is using its two Google Sheets. To move to a database, connect one first:</p>
          <ol>
            <li>In Vercel, open the marketing-hub project, then Storage, and create a Neon Postgres database. Pick the Washington, D.C. region (iad1), where the hub runs.</li>
            <li>Connect it to Production only. That gives the hub its DATABASE_URL.</li>
            <li>Redeploy the hub, then come back to this page.</li>
          </ol>
        </>
      )}

      {connected && home === "moving" && <p>{by || "Someone"} is moving the records now. Nothing can be saved until it&rsquo;s done, usually within a minute. Reload to check.</p>}

      {connected && home === "sheets" && !problem && (
        <>
          <p>
            A database is connected and ready. The hub is still using its two Google Sheets, which hold <strong>{count(total)} rows</strong>. Check the numbers below, then move them.
          </p>
          <ul>
            <li>It usually takes less than a minute. People can still look around, but nothing can be saved until it&rsquo;s done.</li>
            <li>Every row is checked after it&rsquo;s copied. If anything doesn&rsquo;t match, the hub stays on the sheets.</li>
            <li>The sheets aren&rsquo;t changed, but the hub stops using them, and there&rsquo;s no button to go back.</li>
          </ul>
          <form action={moveAction}>
            <ConfirmButton className="button gold" message={`Move ${count(total)} rows to the database? Nobody can save until it's done, usually less than a minute.`}>
              Move everything to the database
            </ConfirmButton>
          </form>
          <Counts counts={counts} heading="In Google Sheets now" />
        </>
      )}

      {home === "database" && (
        <>
          <p>
            The hub has used the database since{" "}
            {since?.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York" })}
            {by && `, when ${by} moved it`}. The two Google Sheets are as they were that day. Nothing reads them now, so changing them does nothing.
          </p>
          {!problem && <Counts counts={counts} heading="In the database now" />}
        </>
      )}
    </div>
  );
}
