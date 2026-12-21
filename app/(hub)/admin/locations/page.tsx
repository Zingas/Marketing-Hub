import type { Metadata } from "next";
import Link from "next/link";
import { config, isDemo, sheetUrl } from "@/lib/config";
import { formatPlanDate } from "@/lib/dates";
import { docsEnabled, listDocs } from "@/lib/location-files";
import { allLocations, locationHref, peopleAt, scriptsFor } from "@/lib/locations";
import { currentMonth, monthLabel, nextMonth } from "@/lib/months";
import { requireAdmin } from "@/lib/session";
import { getSettings } from "@/lib/settings";
import { Notice } from "@/components/Notice";

export const metadata: Metadata = { title: "Locations" };

type Props = { searchParams: Promise<{ q?: string; status?: string; notice?: string; error?: string }> };

const STATUS_FILTERS = ["All", "Pre-launch", "Open", "Archived"] as const;

export default async function LocationsPage({ searchParams }: Props) {
  await requireAdmin();
  const [params, settings] = await Promise.all([searchParams, getSettings()]);
  const q = (params.q ?? "").trim().toLowerCase();
  const status = STATUS_FILTERS.find((s) => s === params.status) ?? "All";
  const month = currentMonth();
  const upcoming = nextMonth(month);

  const all = allLocations(settings);
  const shown = all.filter(
    (l) =>
      (status === "All" ? l.status !== "Archived" || Boolean(q) : l.status === status) &&
      (!q || `${l.name} ${l.displayName} ${l.territory} ${peopleAt(settings, l.name).map((p) => `${p.name} ${p.email}`).join(" ")}`.toLowerCase().includes(q)),
  );
  const docCounts = docsEnabled()
    ? await Promise.all(shown.map((l) => listDocs(l.name).then((d) => d.length).catch(() => null)))
    : shown.map(() => null);

  const filterHref = (s: string) => {
    const p = new URLSearchParams();
    if (s !== "All") p.set("status", s);
    if (q) p.set("q", params.q!);
    const qs = p.toString();
    return `/admin/locations${qs ? `?${qs}` : ""}`;
  };

  return (
    <div className="wrap">
      <div className="page-head with-action">
        <div>
          <h1>Locations</h1>
          <p>
            Each location gets its own page in the hub. The people you add sign in with Google and land on it: &ldquo;Hi, Zinga&rsquo;s of &hellip;&rdquo;
          </p>
        </div>
        <Link href="/admin/locations/new" className="button gold">
          Add a location
        </Link>
      </div>

      <Notice notice={params.notice} error={params.error} />

      <div className="toolbar">
        <nav className="filters" aria-label="Status">
          {STATUS_FILTERS.map((s) => (
            <Link key={s} href={filterHref(s)} className="filter" aria-current={s === status ? "true" : undefined}>
              {s}
              <span className="count">{s === "All" ? all.filter((l) => l.status !== "Archived").length : all.filter((l) => l.status === s).length}</span>
            </Link>
          ))}
        </nav>
        <form action="/admin/locations" className="table-search" role="search">
          {status !== "All" && <input type="hidden" name="status" value={status} />}
          <label htmlFor="loc-q" className="visually-hidden">
            Search locations
          </label>
          <input id="loc-q" name="q" type="search" defaultValue={params.q ?? ""} placeholder="Search by location, person or email" />
        </form>
      </div>

      {all.length === 0 ? (
        <div className="empty">
          <h2>No locations yet</h2>
          <p>Add your first location, then add the email addresses of the people who should see it.</p>
          <Link href="/admin/locations/new" className="button gold">
            Add a location
          </Link>
        </div>
      ) : shown.length === 0 ? (
        <p className="muted">No locations match.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Location</th>
                <th scope="col">Status</th>
                <th scope="col">Launch</th>
                <th scope="col">People</th>
                <th scope="col">Documents</th>
                <th scope="col">Scripts</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((l, i) => {
                const people = peopleAt(settings, l.name);
                const owner = people.find((p) => p.position === "Owner") ?? people[0];
                const now = scriptsFor(settings, l.name, month).length;
                const next = scriptsFor(settings, l.name, upcoming).length;
                return (
                  <tr key={l.name}>
                    <th scope="row">
                      <Link href={locationHref(l.name)} className="row-link">
                        Zinga&rsquo;s of {l.displayName}
                      </Link>
                      <span className="muted small">{l.territory || l.name}</span>
                    </th>
                    <td>
                      <span className={`pill ${l.status.toLowerCase()}`}>{l.status}</span>
                    </td>
                    <td>{l.launchDate ? formatPlanDate(l.launchDate) : <span className="muted">Not set</span>}</td>
                    <td>
                      {people.length ? (
                        <>
                          {owner?.name || owner?.email}
                          {people.length > 1 ? <span className="muted"> +{people.length - 1}</span> : null}
                        </>
                      ) : (
                        <span className="warn">No one yet</span>
                      )}
                    </td>
                    <td>{docCounts[i] === null ? <span className="muted">-</span> : docCounts[i] ? docCounts[i] : <span className="warn">No plan yet</span>}</td>
                    <td>
                      <span title={`${monthLabel(month)} / ${monthLabel(upcoming)}`}>
                        {now} now
                        <span className="muted"> · {next} next</span>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <p className="muted small table-foot">
        Locations, people and scripts are stored in the{" "}
        {config.settingsSheetId && !isDemo ? <a href={sheetUrl(config.settingsSheetId)}>settings sheet</a> : "settings sheet"} (Locations, Users and
        Scripts tabs). Changes made there show up here within a few minutes.
      </p>
    </div>
  );
}
