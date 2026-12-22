import { config, isDemo } from "@/lib/config";
import { currentMonth, nextMonth } from "@/lib/months";
import { getSettings } from "@/lib/settings";
import { scriptsFor } from "@/lib/locations";
import { emailsAt, locationsOf } from "@/lib/social";
import { ensureFolders, uploadsEnabled } from "@/lib/uploads";

export const maxDuration = 300;

/**
 * Runs daily (see vercel.json). Creates this month's and next month's folders, and a folder
 * per script, for every location that isn't archived, so they're waiting in each franchisee's
 * Drive. Each location only gets folders for its own scripts. Running daily also picks up
 * scripts added mid-month and newly added people.
 */
export async function GET(request: Request) {
  if (!isDemo && (!config.cronSecret || request.headers.get("authorization") !== `Bearer ${config.cronSecret}`)) {
    return new Response("Unauthorized", { status: 401 });
  }
  if (!uploadsEnabled()) return Response.json({ skipped: "HUB_UPLOADS_FOLDER_ID is not set" });

  const settings = await getSettings();
  const month = currentMonth();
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
  return Response.json({ month, locations: results });
}
