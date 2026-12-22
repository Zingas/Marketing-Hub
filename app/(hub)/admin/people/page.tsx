import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { config } from "@/lib/config";
import { allLocations, findLocation, locationHref } from "@/lib/locations";
import { requireAdmin } from "@/lib/session";
import { getSettingsForAdmin } from "@/lib/settings";
import type { HubLocation, HubUser } from "@/lib/types";
import { isFixedAdmin } from "@/lib/user-admin";
import { deletePersonAction, savePersonAction } from "./actions";

export const metadata: Metadata = { title: "People" };

type Props = { searchParams: Promise<{ q?: string; show?: string; notice?: string; error?: string }> };

function PersonFields({ person, locations, id, fixed }: { person?: HubUser; locations: HubLocation[]; id: string; fixed?: boolean }) {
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
            readOnly={Boolean(person)}
            defaultValue={person?.email ?? ""}
            placeholder="owner@example.com"
            autoComplete="off"
          />
          <p className="hint">{person ? "To change the email, remove them and add the new one." : "The exact Google account they sign in with."}</p>
        </div>
        <div className="field">
          <label htmlFor={`${id}-name`}>Name</label>
          <input id={`${id}-name`} name="name" maxLength={80} defaultValue={person?.name ?? ""} placeholder="First Last" autoComplete="off" />
        </div>
      </div>
      <div className="field-row three">
        <div className="field">
          <label htmlFor={`${id}-role`}>Access</label>
          <select id={`${id}-role`} name="role" defaultValue={fixed ? "admin" : (person?.role ?? "franchisee")}>
            {!fixed && <option value="franchisee">Franchisee</option>}
            <option value="admin">HQ admin</option>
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
      <p className="hint spaced">
        {fixed ? "This person is always an admin because of a setting in Vercel. " : ""}
        HQ admins see and change everything in the hub, for every location. Franchisees see only their own location.
      </p>
    </>
  );
}

function findLocationName(locations: HubLocation[], name?: string) {
  return locations.find((l) => l.name.toLowerCase() === (name ?? "").toLowerCase())?.name ?? "";
}

export default async function PeoplePage({ searchParams }: Props) {
  const me = await requireAdmin();
  const [params, settings] = await Promise.all([searchParams, getSettingsForAdmin()]);
  const locations = allLocations(settings);
  const q = (params.q ?? "").trim().toLowerCase();
  const show = params.show === "admins" || params.show === "franchisees" ? params.show : "all";

  // Admins named in the HUB_ADMIN_EMAILS setting count even if no one added them here.
  const listed = settings.users.map<HubUser>((u) => (isFixedAdmin(u.email) ? { ...u, role: "admin" } : u));
  const fixedOnly = config.adminEmails
    .filter((e) => !listed.some((u) => u.email === e))
    .map<HubUser>((email) => ({ email, name: "", location: "", role: "admin", position: "" }));
  const everyone = [...listed, ...fixedOnly].sort(
    (a, b) => (a.role === "admin" ? 0 : 1) - (b.role === "admin" ? 0 : 1) || a.location.localeCompare(b.location) || (a.name || a.email).localeCompare(b.name || b.email),
  );
  const matches = (u: HubUser, s: string) => s === "all" || (s === "admins") === (u.role === "admin");
  const people = everyone.filter((u) => matches(u, show) && (!q || `${u.name} ${u.email} ${u.location}`.toLowerCase().includes(q)));

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>People</h1>
        <p>
          Who can sign in, and what they see.
          {config.allowedDomains.length > 0 && ` Anyone with an email at ${config.allowedDomains.join(" or ")} can also sign in and see the general pages, even if they aren't listed.`}
        </p>
      </div>

      <Notice notice={params.notice} error={params.error} />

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

      <div className="toolbar">
        <nav className="filters" aria-label="Show">
          {(
            [
              ["all", "Everyone"],
              ["admins", "HQ admins"],
              ["franchisees", "Franchisees"],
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
                  </span>
                  <span className="record-meta">
                    {p.role === "admin" && <span className="pill gold">HQ admin</span>}{" "}
                    {location ? (
                      <>
                        <Link href={locationHref(location.name)}>{location.displayName}</Link>
                        {p.position ? <span className="muted">, {p.position}</span> : null}
                      </>
                    ) : p.role === "admin" ? null : (
                      <span className="warn">No location</span>
                    )}
                  </span>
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
