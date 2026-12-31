import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { config } from "@/lib/config";
import { formatPlanDate } from "@/lib/dates";
import { allLocations, findLocation, locationHref } from "@/lib/locations";
import { ROLE_HELP, ROLE_LABELS, ROLES, worksAcrossLocations, type Role } from "@/lib/permissions";
import { getRecordsOrEmpty } from "@/lib/records";
import { personToView, requireAdmin } from "@/lib/session";
import { getSettingsForAdmin } from "@/lib/settings";
import { formatMoment } from "@/lib/request-kinds";
import type { HubLocation, HubUser } from "@/lib/types";
import { isFixedAdmin } from "@/lib/user-admin";
import { lastVisits, visitsKept } from "@/lib/visits";
import { deletePersonAction, dismissAccessAction, letInAction, savePersonAction } from "./actions";

export const metadata: Metadata = { title: "People" };

type Props = { searchParams: Promise<{ q?: string; show?: string; notice?: string; error?: string }> };

function PersonFields({ person, locations, id, fixed, known }: { person?: HubUser; locations: HubLocation[]; id: string; fixed?: boolean; known?: { email: string; name: string } }) {
  return (
    <>
      <div className="field-row">
        <div className="field">
          <label htmlFor={`${id}-email`}>Email</label>
          <input
            id={`${id}-email`}
            name="email"
            type="email"
            required
            readOnly={Boolean(person ?? known)}
            defaultValue={person?.email ?? known?.email ?? ""}
            placeholder="owner@example.com"
            autoComplete="off"
          />
          <p className="hint">{person ? "To change the email, remove them and add the new one." : known ? "Google confirmed this address is theirs." : "The exact Google account they sign in with."}</p>
        </div>
        <div className="field">
          <label htmlFor={`${id}-name`}>Name</label>
          <input id={`${id}-name`} name="name" maxLength={80} defaultValue={person?.name ?? known?.name ?? ""} placeholder="First Last" autoComplete="off" />
        </div>
      </div>
      <div className="field-row three">
        <div className="field">
          <label htmlFor={`${id}-role`}>Access</label>
          <select id={`${id}-role`} name="role" defaultValue={fixed ? "admin" : (person?.role ?? "franchisee")}>
            {(fixed ? (["admin"] as const) : LISTED_ROLES).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-location`}>Location</label>
          <select id={`${id}-location`} name="location" defaultValue={findLocationName(locations, person?.location)}>
            <option value="">No location</option>
            {locations.map((l) => (
              <option key={l.name} value={l.name}>
                {l.displayName}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-position`}>Position</label>
          <select id={`${id}-position`} name="position" defaultValue={person?.position === "Owner" ? "Owner" : "Team"}>
            <option>Owner</option>
            <option>Team</option>
          </select>
        </div>
      </div>
      {fixed && <p className="hint spaced">This person is always an admin because of a setting in Vercel.</p>}
    </>
  );
}

/** Location people first, since that's who HQ adds most. */
const LISTED_ROLES: Role[] = [...ROLES].sort((a, b) => Number(worksAcrossLocations(a)) - Number(worksAcrossLocations(b)));

function findLocationName(locations: HubLocation[], name?: string) {
  return locations.find((l) => l.name.toLowerCase() === (name ?? "").toLowerCase())?.name ?? "";
}

export default async function PeoplePage({ searchParams }: Props) {
  const me = await requireAdmin();
  const [params, settings, records, visits] = await Promise.all([
    searchParams,
    getSettingsForAdmin(),
    getRecordsOrEmpty(),
    // This page can do without the log.
    visitsKept()
      ? lastVisits().catch((error) => {
          console.error("Couldn't read the sign-in log:", error);
          return null;
        })
      : null,
  ]);
  const asking = records.access.filter((a) => a.status === "New");
  const locations = allLocations(settings);
  const q = (params.q ?? "").trim().toLowerCase();
  const show = params.show === "hq" || params.show === "locations" ? params.show : "all";

  // Admins named in the HUB_ADMIN_EMAILS setting count even if no one added them here.
  const listed = settings.users.map<HubUser>((u) => (isFixedAdmin(u.email) ? { ...u, role: "admin" } : u));
  const fixedOnly = config.adminEmails
    .filter((e) => !listed.some((u) => u.email === e))
    .map<HubUser>((email) => ({ email, name: "", location: "", role: "admin", position: "" }));
  const everyone = [...listed, ...fixedOnly].sort(
    (a, b) => Number(worksAcrossLocations(b.role)) - Number(worksAcrossLocations(a.role)) || a.location.localeCompare(b.location) || (a.name || a.email).localeCompare(b.name || b.email),
  );
  const matches = (u: HubUser, s: string) => s === "all" || (s === "hq") === worksAcrossLocations(u.role);
  const people = everyone.filter((u) => matches(u, show) && (!q || `${u.name} ${u.email} ${u.location}`.toLowerCase().includes(q)));

  return (
    <div className="wrap">
      <div className="page-head with-action">
        <div>
          <h1>People</h1>
          <p>
            Who can sign in, and what they see. Press &ldquo;View as&rdquo; beside someone to look at the hub the way they do.
            {config.allowedDomains.length > 0 && ` Anyone with an email at ${config.allowedDomains.join(" or ")} can also sign in and see the general pages, even if they aren't listed.`}
          </p>
        </div>
        <Link className="button secondary" href="/admin/people/log">
          Sign-in log
        </Link>
      </div>

      <Notice notice={params.notice} error={params.error} />

      {asking.length > 0 && (
        <section className="ov-card" aria-labelledby="asking-heading">
          <h2 id="asking-heading">Asking for access</h2>
          <p className="muted small">These people tried to sign in and weren&rsquo;t on the list. Google confirmed each email address, but check that you know the person.</p>
          <ul className="record-list">
            {asking.map((a) => (
              <li key={a.id}>
                <div className="record">
                  <span className="avatar" aria-hidden="true">
                    {(a.name || a.email).slice(0, 1).toUpperCase()}
                  </span>
                  <span className="person">
                    <strong>{a.name || a.email}</strong>
                    <span className="muted small">
                      {a.email}, asked {formatPlanDate(a.on)}
                    </span>
                    {a.note && <span className="record-text">&ldquo;{a.note}&rdquo;</span>}
                  </span>
                </div>
                <details className="edit-row">
                  <summary>
                    Answer<span className="visually-hidden"> {a.name || a.email}</span>
                  </summary>
                  <SaveForm action={letInAction}>
                    <input type="hidden" name="request" value={a.id} />
                    <PersonFields id={`ask-${a.id}`} locations={locations} known={{ email: a.email, name: a.name }} />
                    <button type="submit" className="button gold">
                      Let them in
                    </button>
                  </SaveForm>
                  <form action={dismissAccessAction} className="remove-form">
                    <input type="hidden" name="request" value={a.id} />
                    <ConfirmButton className="link-button danger" message={`Turn down ${a.email}? They aren't told, and they can ask again.`}>
                      Turn it down
                    </ConfirmButton>
                  </form>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="edit-panel" key={`add-${settings.users.length}`}>
        <summary>Add a person</summary>
        <SaveForm action={savePersonAction}>
          <PersonFields id="new" locations={locations} />
          <button type="submit" className="button gold">
            Add person
          </button>
          <p className="hint spaced">Adding someone doesn&rsquo;t email them. Let them know the hub address yourself.</p>
        </SaveForm>
      </details>

      <details className="role-help">
        <summary>What each kind of access can do</summary>
        <dl>
          {LISTED_ROLES.map((r) => (
            <div key={r}>
              <dt>{ROLE_LABELS[r]}</dt>
              <dd>{ROLE_HELP[r]}</dd>
            </div>
          ))}
        </dl>
      </details>

      <div className="toolbar">
        <nav className="filters" aria-label="Show">
          {(
            [
              ["all", "Everyone"],
              ["hq", "HQ and editors"],
              ["locations", "Locations"],
            ] as const
          ).map(([key, label]) => (
            <Link key={key} href={`/admin/people${key === "all" ? "" : `?show=${key}`}`} className="filter" aria-current={show === key ? "true" : undefined}>
              {label} <span className="count">{everyone.filter((u) => matches(u, key)).length}</span>
            </Link>
          ))}
        </nav>
        <form action="/admin/people" className="table-search" role="search">
          {show !== "all" && <input type="hidden" name="show" value={show} />}
          <label htmlFor="people-q" className="visually-hidden">
            Search people
          </label>
          <input id="people-q" name="q" type="search" defaultValue={params.q ?? ""} placeholder="Search by name, email or location" />
        </form>
      </div>

      {people.length === 0 ? (
        <p className="muted">No one matches.</p>
      ) : (
        <ul className="record-list">
          {people.map((p) => {
            const location = findLocation(settings, p.location);
            const inList = settings.users.some((u) => u.email === p.email);
            const lastHere = visits?.last.get(p.email);
            return (
              // Remounts after a save, so the edit panel closes and shows the new values.
              <li key={JSON.stringify(p)}>
                <div className="record">
                  <span className="avatar" aria-hidden="true">
                    {(p.name || p.email).slice(0, 1).toUpperCase()}
                  </span>
                  <span className="person">
                    <strong>
                      {p.name || p.email}
                      {p.email === me.email ? " (you)" : ""}
                    </strong>
                    <span className="muted small">{p.email}</span>
                    {visits?.began && (
                      <span className="muted small">{lastHere ? `Last here ${formatMoment(lastHere.toISOString())}` : `Not here since the log began on ${formatPlanDate(visits.began, "short")}`}</span>
                    )}
                  </span>
                  <span className="record-meta">
                    <span className={worksAcrossLocations(p.role) ? "pill gold" : "pill"}>{ROLE_LABELS[p.role]}</span>{" "}
                    {location ? (
                      <>
                        <Link href={locationHref(location.name)}>{location.displayName}</Link>
                        {p.position ? <span className="muted">, {p.position}</span> : null}
                      </>
                    ) : worksAcrossLocations(p.role) ? null : (
                      <span className="warn">No location</span>
                    )}
                  </span>
                  {personToView(p.email, settings) && (
                    <form action="/api/view-as" method="post">
                      <input type="hidden" name="email" value={p.email} />
                      <button type="submit" className="button secondary small">
                        View as<span className="visually-hidden"> {p.name || p.email}</span>
                      </button>
                    </form>
                  )}
                </div>
                {inList ? (
                  <details className="edit-row">
                    <summary>
                      Edit<span className="visually-hidden"> {p.name || p.email}</span>
                    </summary>
                    <SaveForm action={savePersonAction}>
                      <input type="hidden" name="editing" value={p.email} />
                      <PersonFields id={p.email} person={p} locations={locations} fixed={isFixedAdmin(p.email)} />
                      <button type="submit" className="button">
                        Save
                      </button>
                    </SaveForm>
                    {p.email !== me.email && (
                      <form action={deletePersonAction} className="remove-form">
                        <input type="hidden" name="email" value={p.email} />
                        <ConfirmButton className="link-button danger" message={`Remove ${p.name || p.email} from the hub?`}>
                          Remove from the hub
                        </ConfirmButton>
                      </form>
                    )}
                  </details>
                ) : (
                  <p className="muted small">Set as an admin in Vercel.</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
