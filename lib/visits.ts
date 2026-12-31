import "server-only";
import { after } from "next/server";
import { isDemo } from "./config";
import { today } from "./dates";
import { databaseConnected, query } from "./db";
import { demoVisits } from "./demo-visits";

// Who has been in the hub, and when: one row per person per day. A Google sign-in lasts 30 days,
// so sign-ins alone would make someone who's here daily look like they came once.
// It has its own table (see lib/db.ts) and isn't one of the records in lib/tables.ts, because
// those are all read on most pages and this only ever grows.

export interface Visit {
  email: string;
  /** "YYYY-MM-DD" in Eastern time. */
  day: string;
  firstAt: Date;
  lastAt: Date;
  /** Their latest Google sign-in that day, if they had to sign in. */
  signedInAt: Date | null;
}

/** Each copy of the hub saves someone's visit this often at most. */
export const SAVE_EVERY_MS = 5 * 60 * 1000;
const saved = new Map<string, number>();

/** The log needs the database. Someone trying out a preview isn't using the hub. */
export const visitsKept = () => isDemo || databaseConnected();
const recording = () => databaseConnected() && process.env.VERCEL_ENV !== "preview";

async function save(email: string, at: Date, signedIn: boolean) {
  await query(
    `INSERT INTO hub.visits AS v (email, day, first_at, last_at, signed_in_at) VALUES ($1, $2, $3, $3, $4)
     ON CONFLICT (email, day) DO UPDATE SET
       first_at = least(v.first_at, excluded.first_at),
       last_at = greatest(v.last_at, excluded.last_at),
       signed_in_at = coalesce(excluded.signed_in_at, v.signed_in_at)`,
    [email, today(at), at.toISOString(), signedIn ? at.toISOString() : null],
  );
}

/** Saves once the page has been sent, so nobody waits for it. A problem here never gets in anyone's way. */
function note(email: string, signedIn: boolean) {
  const at = new Date();
  try {
    after(() => save(email.toLowerCase(), at, signedIn).catch((error) => console.error("Couldn't save a visit:", error)));
  } catch (error) {
    console.error("Couldn't note a visit:", error);
  }
}

export function noteSignIn(email: string) {
  if (recording()) note(email, true);
}

export function noteVisit(email: string) {
  if (!recording() || Date.now() - (saved.get(email) ?? 0) < SAVE_EVERY_MS) return;
  saved.set(email, Date.now());
  note(email, false);
}

/** Visits on or after `since` ("" for all of them), newest first. */
export async function listVisits(since: string): Promise<Visit[]> {
  const rows = isDemo
    ? demoVisits().filter((v) => v.day >= since)
    : await query<Visit>(
        `SELECT email, day::text AS day, first_at AS "firstAt", last_at AS "lastAt", signed_in_at AS "signedInAt"
         FROM hub.visits WHERE $1 = '' OR day >= nullif($1, '')::date`,
        [since],
      );
  return rows.sort((a, b) => b.day.localeCompare(a.day) || b.lastAt.getTime() - a.lastAt.getTime());
}

export interface LastVisits {
  /** The first day in the log, or "" if nobody has been here since it started. */
  began: string;
  /** By email. */
  last: Map<string, Date>;
}

export async function lastVisits(): Promise<LastVisits> {
  const rows = isDemo
    ? demoVisits().map((v) => ({ email: v.email, began: v.day, last: v.lastAt }))
    : await query<{ email: string; began: string; last: Date }>("SELECT email, min(day)::text AS began, max(last_at) AS last FROM hub.visits GROUP BY email");
  const last = new Map<string, Date>();
  for (const r of rows) if (r.last > (last.get(r.email) ?? 0)) last.set(r.email, r.last);
  return { began: rows.map((r) => r.began).sort()[0] ?? "", last };
}
