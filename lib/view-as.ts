import "server-only";
import { cookies } from "next/headers";
import { SheetWriteError } from "./write-error";

// Lets an HQ admin look at the hub as someone else. The cookie only names that person. Whether it
// counts is decided in lib/session.ts on every request, and only for a signed-in HQ admin.
// It's for looking: while it's on, nothing can be saved, sent or uploaded, so nothing HQ presses
// can end up in the hub as if that person did it.

const COOKIE = "hub_view_as";

export const LOOK_ONLY = "You're viewing the hub as someone else, so nothing was changed. Switch back at the top right first.";

/** The email of the person being viewed as, or "". */
export async function viewingAs(): Promise<string> {
  return (await cookies()).get(COOKIE)?.value ?? "";
}

export async function startViewing(email: string) {
  (await cookies()).set(COOKIE, email, { path: "/", httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
}

export async function stopViewing() {
  (await cookies()).delete(COOKIE);
}

/** Everything that saves, sends or uploads calls this first. It goes by the cookie alone, to be on the safe side. */
export async function checkNotViewing() {
  // Outside a request, as in the tests, there's no cookie to read.
  if (await viewingAs().catch(() => "")) throw new SheetWriteError(LOOK_ONLY);
}
