import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { signIn } from "@/auth";
import { Logo } from "@/components/Logo";
import { askForAccess, readAsk } from "@/lib/access-requests";
import { isDemo } from "@/lib/config";
import { getViewer, homeFor } from "@/lib/session";
import { stopViewing } from "@/lib/view-as";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  AccessDenied: "That Google account doesn't have access to the hub. Ask the marketing team to add your email, then try again.",
  Configuration: "Sign-in isn't set up correctly. Let the marketing team know.",
  AskFailed: "Your request didn't go through. Try signing in again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; ask?: string; asked?: string }> }) {
  const { error, ask, asked } = await searchParams;
  const asker = readAsk(ask);
  if (!isDemo || !(asker || asked)) {
    const viewer = await getViewer();
    if (viewer) redirect(homeFor(viewer));
  }

  async function signInWithGoogle() {
    "use server";
    // Whoever signs in next might be someone else.
    await stopViewing();
    await signIn("google", { redirectTo: "/" });
  }

  async function askAction(form: FormData) {
    "use server";
    // Read the note again: the page it came from can't be trusted.
    const person = readAsk(String(form.get("ask") ?? ""));
    let sent = false;
    if (person) {
      try {
        await askForAccess(person, String(form.get("note") ?? "").replace(/\s+/g, " ").trim());
        sent = true;
      } catch (problem) {
        console.error("Saving the access request failed:", problem);
      }
    }
    redirect(sent ? "/login?asked=1" : "/login?error=AskFailed");
  }

  return (
    <main className="login">
      <div className="hero">
        <div className="wrap" style={{ width: "100%" }}>
          <Logo markColor="#B08D57" />
        </div>
      </div>
      <div className="login-panel">
        <h1>Marketing Hub</h1>
        {asked ? (
          <>
            <p role="status">Your request is with the marketing team. Once they add you, sign in here with the same Google account.</p>
          </>
        ) : asker ? (
          <>
            <p>
              <strong>{asker.email}</strong> isn&rsquo;t on the hub&rsquo;s list yet. You can ask the marketing team to add you.
            </p>
            <form action={askAction} className="ask-access">
              <input type="hidden" name="ask" value={ask} />
              <div className="field">
                <label htmlFor="note">Which location are you with? (optional)</label>
                <input id="note" name="note" maxLength={300} autoComplete="organization" />
              </div>
              <button type="submit" className="button gold">
                Ask for access
              </button>
            </form>
            <p className="small">Signed in with the wrong account? Try another one below.</p>
          </>
        ) : (
          <>
            <p>Logos, job photos, print files and ordering links for Zinga&rsquo;s franchise owners and their teams.</p>
            {error ? <p className="login-error">{ERRORS[error] ?? "Sign-in didn't work. Try again."}</p> : null}
          </>
        )}
        <form action={signInWithGoogle}>
          <button type="submit" className={asker || asked ? "button secondary" : "button"}>
            Sign in with Google
          </button>
        </form>
        <p style={{ fontSize: "0.9rem" }}>Use the email address the marketing team has on file for you.</p>
      </div>
    </main>
  );
}
