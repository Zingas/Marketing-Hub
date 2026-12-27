import "server-only";
import { databaseConnected, query } from "./db";

// Where the hub's records live. They start in the two Google Sheets. HQ moves them to the
// database with one button (lib/move.ts), and from then on the sheets aren't read or written.

export type Home = "sheets" | "moving" | "database";

/** A move that hasn't finished after this long has failed, and the sheets are still in charge. */
export const MOVE_MINUTES = 5;

export interface HomeState {
  home: Home;
  since: Date | null;
  by: string;
}

export async function homeState(): Promise<HomeState> {
  if (!databaseConnected()) return { home: "sheets", since: null, by: "" };
  const [row] = await query<{ home: Home; since: Date; by_whom: string; late: boolean }>(
    `SELECT home, since, by_whom, since < now() - interval '${MOVE_MINUTES} minutes' AS late FROM hub.state`,
  );
  if (!row || (row.home === "moving" && row.late)) return { home: "sheets", since: null, by: "" };
  return { home: row.home, since: row.since, by: row.by_whom };
}

/** The hub never goes back to the sheets, so once it has moved there's no need to ask again. */
let moved = false;

/** If the database can't be reached this fails instead of guessing, so nothing is saved to the wrong place. */
export async function recordsHome(): Promise<Home> {
  if (moved) return "database";
  const { home } = await homeState();
  moved = home === "database";
  return home;
}
