import "server-only";
import { config } from "./config";
import { findLocation } from "./locations";
import { ROLE_LABELS, ROLES, worksAcrossLocations } from "./permissions";
import { getSettingsFresh } from "./settings";
import { appendRow, deleteRow, readRows, SheetWriteError, updateRow } from "./sheet-write";
import { TABS } from "./tabs";

// What HQ's People page changes: who can use the hub, and what each person can do.

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface PersonInput {
  email: string;
  name: string;
  role: string;
  location: string;
  position: string;
}

/** Admins named in the HUB_ADMIN_EMAILS setting can't be changed from the hub. */
export function isFixedAdmin(email: string) {
  return config.adminEmails.includes(email.toLowerCase());
}

/** Adds someone, or changes them if `editing` is their current email. `me` is the admin making the change. */
export async function savePerson(input: PersonInput, editing: string, me: string): Promise<string> {
  const email = input.email.trim().toLowerCase();
  if (!EMAIL.test(email)) throw new SheetWriteError("That email address doesn't look right.");
  const role = ROLES.find((r) => r === input.role);
  if (!role) throw new SheetWriteError("Pick what this person can do.");
  const across = worksAcrossLocations(role);
  if (role !== "admin" && email === me && !isFixedAdmin(me)) throw new SheetWriteError("You can't take away your own admin access. Ask another admin to do it.");

  const settings = await getSettingsFresh();
  const location = input.location ? findLocation(settings, input.location) : null;
  if (input.location && !location) throw new SheetWriteError("That location doesn't exist anymore.");
  if (!across && !location) throw new SheetWriteError(`Pick the location this person belongs to. Only ${ROLES.filter(worksAcrossLocations).map((r) => ROLE_LABELS[r].replace(/^V/, "v")).join(", ")} can go without one.`);

  const name = input.name.trim().slice(0, 80);
  const position = location ? (input.position === "Owner" ? "Owner" : "Team") : "";
  const values = [email, name, location?.name ?? "", role, position];
  const rows = await readRows(TABS.users);
  const row = rows.find((r) => r.values[0].toLowerCase() === email);
  if (!editing) {
    if (row) throw new SheetWriteError(`${email} is already in the hub. Find them in the list and choose Edit.`);
    await appendRow(TABS.users, values);
    return across ? `${name || email} can now sign in with ${email} as: ${ROLE_LABELS[role]}.` : `${name || email} can now sign in and see ${location!.displayName}.`;
  }
  if (!row || editing.toLowerCase() !== email) throw new SheetWriteError("That person isn't in the hub anymore. Reload the page.");
  await updateRow(TABS.users, row.row, values);
  return `Saved ${name || email}.`;
}

export async function deletePerson(email: string, me: string): Promise<string> {
  if (email.toLowerCase() === me) throw new SheetWriteError("You can't remove yourself. Ask another admin to do it.");
  const row = (await readRows(TABS.users)).find((r) => r.values[0].toLowerCase() === email.toLowerCase());
  if (!row) throw new SheetWriteError("That person isn't in the hub anymore.");
  await deleteRow(TABS.users, row.row);
  const who = row.values[1] || email;
  if (isFixedAdmin(email)) return `Removed ${who} from the list. They're still an admin because of the HUB_ADMIN_EMAILS setting in Vercel.`;
  return keepsBasicAccess(email) ? `${who} no longer has admin or location access. They can still sign in, because everyone at ${email.split("@")[1]} can.` : `${who} can't sign in anymore.`;
}

/** Everyone at an allowed domain can sign in, listed or not. */
export function keepsBasicAccess(email: string) {
  return config.allowedDomains.includes(email.toLowerCase().split("@")[1] ?? "");
}
