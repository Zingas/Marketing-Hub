import { today } from "./dates";
import type { Visit } from "./visits";

// Made-up visits for demo mode, counted back from now so there's always something recent.
// Omaha's owner has none, to show what that looks like.

/** email, days ago, minutes between first and last, whether they signed in that day */
const SAMPLE: [string, number, number, boolean][] = [
  ["demo@zingashome.com", 0, 95, false],
  ["owner.verobeach@example.com", 0, 12, true],
  ["reviewer@example.com", 1, 210, false],
  ["owner.verobeach@example.com", 1, 0, false],
  ["owner.nashville@example.com", 3, 34, true],
  ["demo@zingashome.com", 3, 180, true],
  ["office.verobeach@example.com", 6, 8, true],
  ["editor@example.com", 9, 61, true],
  ["owner.nashville@example.com", 24, 17, false],
];

export function demoVisits(now = new Date()): Visit[] {
  return SAMPLE.map(([email, daysAgo, minutes, signedIn], i) => {
    const lastAt = new Date(now.getTime() - daysAgo * 86_400_000 - i * 60_000);
    const firstAt = new Date(lastAt.getTime() - minutes * 60_000);
    // A visit belongs to one day, even when the sample would start before midnight.
    const start = today(firstAt) === today(lastAt) ? firstAt : lastAt;
    return { email, day: today(lastAt), firstAt: start, lastAt, signedInAt: signedIn ? start : null };
  });
}
