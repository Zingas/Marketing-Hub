import type { Metadata } from "next";
import Link from "next/link";
import { ScriptEditor } from "@/components/ScriptEditor";
import { back } from "@/lib/admin-action";
import { activeLocations, findLocation } from "@/lib/locations";
import { currentMonth, isMonth, monthChoices, monthLabel, nextMonth } from "@/lib/months";
import { requireAdmin } from "@/lib/session";
import { getSettingsForAdmin } from "@/lib/settings";
import { saveScriptAction } from "../actions";

export const metadata: Metadata = { title: "Write a script" };

type Props = { searchParams: Promise<{ ref?: string; from?: string; month?: string; location?: string }> };

/** Writes a new script, edits one (?ref=), or starts from a copy (?from=). */
export default async function EditScriptPage({ searchParams }: Props) {
  await requireAdmin();
  const [params, settings] = await Promise.all([searchParams, getSettingsForAdmin()]);
  const wanted = params.ref || params.from;
  const source = wanted ? settings.allScripts.find((s) => s.ref === wanted) : undefined;
  if (wanted && !source) back("/admin/scripts", "error", "Someone changed or removed that script since you opened the page. Here's the latest.");

  const only = findLocation(settings, params.location);
  const blank = {
    month: isMonth(params.month) ? params.month : nextMonth(currentMonth()),
    title: "",
    script: "",
    notes: [],
    length: "",
    locations: only ? [only.name] : [],
    draft: true,
  };
  const start = source ?? blank;
  // Archived or renamed locations stay ticked, so saving doesn't silently change who gets the script.
  const active = activeLocations(settings).map(({ name, displayName, town, neighborhood }) => ({ name, displayName, town, neighborhood }));
  const others = start.locations.flatMap((l) => {
    if (active.some((a) => a.name.toLowerCase() === l.toLowerCase())) return [];
    const found = findLocation(settings, l);
    return found ? [{ name: found.name, displayName: `${found.displayName} (archived)`, town: found.town, neighborhood: found.neighborhood }] : [];
  });
  const cancelHref = `/admin/scripts?month=${start.month}`;
  const heading = params.ref ? "Edit the script" : params.from ? "Copy a script" : "Write a script";

  return (
    <div className="wrap">
      <nav aria-label="Breadcrumb" className="crumbs-nav">
        <ol className="crumbs">
          <li>
            <Link href="/admin/scripts">Scripts</Link>
          </li>
          <li>
            <Link href={cancelHref}>{monthLabel(start.month)}</Link>
          </li>
          <li aria-current="page">{heading}</li>
        </ol>
      </nav>
      <div className="page-head">
        <h1>{heading}</h1>
      </div>
      <ScriptEditor
        key={`${params.ref}-${params.from}`}
        action={saveScriptAction}
        start={start}
        editing={params.ref ?? ""}
        months={monthChoices(start.month)}
        locations={[...active, ...others]}
        cancelHref={cancelHref}
      />
    </div>
  );
}
