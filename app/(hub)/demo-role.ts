"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isDemo } from "@/lib/config";
import { parseRole } from "@/lib/permissions";
import { DEMO_ROLE_COOKIE } from "@/lib/session";

/** Demo mode only: look at the hub as someone with a different role. */
export async function switchDemoRole(form: FormData) {
  if (!isDemo) redirect("/");
  const role = parseRole(String(form.get("role") ?? ""));
  (await cookies()).set(DEMO_ROLE_COOKIE, role, { path: "/", sameSite: "lax" });
  redirect(role === "editor" ? "/editing" : "/");
}
