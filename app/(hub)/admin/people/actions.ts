"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { requireAdmin } from "@/lib/session";
import { deletePerson, savePerson } from "@/lib/user-admin";

export async function savePersonAction(form: FormData): Promise<SaveResult> {
  const me = await requireAdmin();
  return save("/admin/people", () =>
    savePerson(
      {
        email: field(form, "email"),
        name: field(form, "name"),
        role: field(form, "role"),
        location: field(form, "location"),
        position: field(form, "position"),
      },
      field(form, "editing"),
      me.email,
    ),
  );
}

export async function deletePersonAction(form: FormData) {
  const me = await requireAdmin();
  await attempt("/admin/people", () => deletePerson(field(form, "email"), me.email));
}
