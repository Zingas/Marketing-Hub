"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { changeRecord, SheetWriteError } from "@/lib/records";
import { requireAdmin } from "@/lib/session";
import { deletePerson, savePerson } from "@/lib/user-admin";

export async function savePersonAction(form: FormData): Promise<SaveResult> {
  const me = await requireAdmin();
  return save("/admin/people", () => savePerson(personFrom(form), field(form, "editing"), me.email));
}

const personFrom = (form: FormData) => ({
  email: field(form, "email"),
  name: field(form, "name"),
  role: field(form, "role"),
  location: field(form, "location"),
  position: field(form, "position"),
});

/** Adds someone who asked for access. */
export async function letInAction(form: FormData): Promise<SaveResult> {
  const me = await requireAdmin();
  return save("/admin/people", async () => {
    // Add the address Google confirmed, not whatever the form says.
    let email = "";
    await changeRecord("access", field(form, "request"), (old) => {
      if (old.status !== "New") throw new SheetWriteError("Someone already answered that request. Reload the page.");
      email = old.email;
      return {};
    });
    const note = await savePerson({ ...personFrom(form), email }, "", me.email);
    await changeRecord("access", field(form, "request"), { status: "Added" });
    return `${note} Let them know they can sign in.`;
  });
}

export async function dismissAccessAction(form: FormData) {
  await requireAdmin();
  await attempt("/admin/people", async () => {
    await changeRecord("access", field(form, "request"), { status: "Turned down" });
    return "Turned it down.";
  });
}

export async function deletePersonAction(form: FormData) {
  const me = await requireAdmin();
  await attempt("/admin/people", () => deletePerson(field(form, "email"), me.email));
}
