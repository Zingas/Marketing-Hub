import { can } from "@/lib/permissions";
import { sameOrigin } from "@/lib/same-origin";
import { getViewer, homeFor, personToView } from "@/lib/session";
import { getSettingsFresh } from "@/lib/settings";
import { startViewing, stopViewing } from "@/lib/view-as";

// These are plain forms, not server actions, so the browser loads a whole new page: it starts at
// the top, and nothing it had kept from the last person's pages is shown.
const go = (Location: string) => new Response(null, { status: 303, headers: { Location } });

const REFUSED = "You can't view the hub as that person. They can't sign in right now, or they're an HQ admin like you.";

/** Starts viewing the hub as the person whose email is sent (HQ admins only), or goes back to being yourself if there isn't one. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response("Forbidden", { status: 403 });
  const email = String((await request.formData()).get("email") ?? "").trim();
  if (!email) {
    await stopViewing();
    return go("/admin/people");
  }
  const viewer = await getViewer();
  if (!viewer) return go("/login");
  if (!can(viewer, "hq")) return go(homeFor(viewer));
  const them = personToView(email, await getSettingsFresh());
  if (!them) return go(`/admin/people?error=${encodeURIComponent(REFUSED)}`);
  await startViewing(them.email);
  return go(homeFor(them));
}
