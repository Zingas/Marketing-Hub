import { config, isDemo } from "@/lib/config";
import { today } from "@/lib/dates";
import { currentMonth, nextMonth, prevMonth } from "@/lib/months";
import { reportsReady } from "@/lib/outbox";
import { prepareRecords, recordsEnabled } from "@/lib/records";
import { getSettings } from "@/lib/settings";
import { scriptsFor } from "@/lib/locations";
import { emailsAt, locationsOf } from "@/lib/social";
import { ensureFolders, uploadsEnabled } from "@/lib/uploads";

export const maxDuration = 300;

/**
 * Runs daily (see vercel.json). Gets the private records sheet ready, and at the start of the
 * month writes the emails about last month's reports. Then it creates this month's and next
 * month's folders, and a folder per script, for every location that isn't archived, so they're
 * waiting in each franchisee's Drive. Each location only gets folders for its own scripts.
 * Running daily also picks up scripts added mid-month and newly added people.
 */
export async function GET(request: Request) {
  if (!isDemo && (!config.cronSecret || request.headers.get("authorization") !== `Bearer ${config.cronSecret}`)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const month = currentMonth();
  const problem = await prepareRecords().then(
    () => undefined,
    (error) => {
      console.error("Private records aren't ready:", error);
      return error instanceof Error ? error.message : String(error);
    },
  );
  // Each report's email is only written once, so the next few days are only there in case the 1st fails.
  const reports = recordsEnabled() && !problem && Number(today().slice(8)) <= 5 ? await reportsReady(prevMonth(month)) : 0;
  const start = { month, reports, ...(problem ? { records: problem } : {}) };
  if (!uploadsEnabled()) return Response.json({ ...start, skipped: "HUB_UPLOADS_FOLDER_ID is not set" });

  const settings = await getSettings();
  const next = nextMonth(month);
  const results: Record<string, string> = {};
  for (const location of locationsOf(settings)) {
    try {
      let count = 0;
      for (const m of [month, next]) {
        const scripts = scriptsFor(settings, location, m);
        // Only make next month's folder once its scripts are posted.
        if (m === next && !scripts.length) continue;
        await ensureFolders(location, m, scripts, emailsAt(settings, location));
        count += scripts.length;
      }
      results[location] = `ok, ${count} scripts`;
    } catch (error) {
      results[location] = error instanceof Error ? error.message : String(error);
    }
  }
  return Response.json({ ...start, locations: results });
}
