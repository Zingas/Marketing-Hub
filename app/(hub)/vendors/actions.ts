"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { email, line, link, needed, text } from "@/lib/form";
import { pickedLocations } from "@/lib/place";
import { addRecord, changeRecord, dropRecord } from "@/lib/records";
import { requireAdmin } from "@/lib/session";

export async function saveVendorAction(form: FormData): Promise<SaveResult> {
  await requireAdmin();
  return save("/vendors", async () => {
    const vendor = {
      name: needed(form, "name", "Add the vendor's name.", 100),
      what: needed(form, "what", "Say what they're for, like Vehicle wraps.", 100),
      contact: line(form, "contact", 80),
      phone: line(form, "phone", 40),
      email: email(form, "email"),
      website: link(form, "website"),
      price: text(form, "price", 1000),
      send: text(form, "send", 1000),
      locations: await pickedLocations(form),
    };
    const id = field(form, "id");
    if (id) await changeRecord("vendors", id, vendor, field(form, "ref"));
    else await addRecord("vendors", vendor);
    return `Saved ${vendor.name}.`;
  });
}

export async function removeVendorAction(form: FormData) {
  await requireAdmin();
  await attempt("/vendors", async () => `Removed ${(await dropRecord("vendors", field(form, "id"))).name}.`);
}
