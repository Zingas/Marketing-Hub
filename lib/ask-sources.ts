import { displayName, isPhotographic } from "./assets";
import { isForPlace } from "./announcements";
import { BRAND_COLORS, COLOR_RULE, LOGO_FILES, LOGO_RULE, TYPE_RULE, VOICE_PAIRS, VOICE_RULE, WORDS_TO_SKIP, WORDS_TO_USE } from "./brand";
import { calendarFor } from "./calendar";
import { formatPlanDate } from "./dates";
import { folderPath } from "./drive";
import { chosenTotals, moneyPlan, optionStatus } from "./fund";
import { currentWrap } from "./library-view";
import { planFor, scriptsFor } from "./locations";
import { formatCents } from "./money";
import { monthLabel, nextMonth } from "./months";
import { sameName, splitList } from "./names";
import { can } from "./permissions";
import type { Records } from "./tables";
import type { HubIndex, HubLocation, HubSettings, Viewer } from "./types";

// What Ask the hub may answer from. Each source is something this person can already open in the
// hub, so an answer never shows them more than the pages do.

export interface Source {
  title: string;
  /** Where to read it in the hub. */
  href: string;
  /** Short passages. An answer points at the ones it used. */
  passages: string[];
}

export interface AskInput {
  viewer: Viewer;
  settings: HubSettings;
  records: Records;
  library: HubIndex;
  place: HubLocation | null;
  today: string;
}

const dollars = (cents: number) => formatCents(cents);

export function hubSources({ viewer, settings, records, library, place, today }: AskInput): Source[] {
  const month = today.slice(0, 7);
  const across = can(viewer, "allLocations");
  const money = can(viewer, "money");
  const at = (path: string) => (across && place ? `${path}${path.includes("?") ? "&" : "?"}location=${encodeURIComponent(place.name)}` : path);
  const sources: Source[] = [];
  const add = (title: string, href: string, passages: (string | false | undefined | null)[]) => {
    const kept = passages.filter((p): p is string => Boolean(p && p.trim()));
    if (kept.length) sources.push({ title, href, passages: kept });
  };

  if (place) {
    const plan = planFor(settings, place.name);
    const home = across ? `/?as=${encodeURIComponent(place.name)}` : "/";
    add(`Zinga's of ${place.displayName}`, home, [
      `Zinga's of ${place.displayName} (${place.name}) is ${place.status.toLowerCase()}.${place.launchDate ? ` Its launch date is ${formatPlanDate(place.launchDate)}.` : ""}`,
      place.territory && `Territory: ${place.territory}.`,
      ...plan.milestones.map((m) => `Coming up on ${formatPlanDate(m.date)}: ${m.label}.`),
      ...plan.phases.map((p) => `From ${formatPlanDate(p.date)}, the plan moves to "${p.label}".${p.note ? ` ${p.note}` : ""}`),
      ...(money ? plan.stats.map((s) => `${s.label}: ${s.value}.${s.note ? ` ${s.note}` : ""}`) : []),
    ]);

    if (money) {
      const m = moneyPlan(records, place, month);
      const totals = chosenTotals(m.items, m.checks);
      add("Go-to-market fund", at("/fund"), [
        totals.count > 0 && `${totals.count} local marketing options are chosen, for ${dollars(totals.total)} in all.`,
        ...m.items.map((i, n) => `${m.options[n].name}: ${dollars(i.total)}, ${i.chosen ? "chosen" : "looked at but not chosen"}.${m.options[n].signedOn && i.chosen ? ` ${optionStatus(m.options[n])} ${formatPlanDate(m.options[n].signedOn)}.` : ""}${m.options[n].note ? ` ${m.options[n].note}` : ""}`),
        ...m.checks.map((c) => {
          const each = c.rule.basis === "month" ? "a month" : "for the whole stretch";
          const first = c.months[0];
          const last = c.months[c.months.length - 1];
          if (!first) return null;
          return `${c.rule.name} (${monthLabel(first.month)} to ${monthLabel(last.month)}): the franchise minimum is ${dollars(c.minimum.total)} ${each}${c.rule.percent ? `, or ${c.rule.percent}% of net revenue if that's more` : ""}.${c.minimum.local ? ` At least ${dollars(c.minimum.local)} of it is local marketing.` : ""}${c.minimum.digital ? ` At least ${dollars(c.minimum.digital)} of it is paid media.` : ""} Planned so far: ${dollars(c.planned.digital)} paid media and ${dollars(c.planned.local)} local marketing.`;
        }),
      ]);
    }

    for (const m of [month, nextMonth(month)]) {
      for (const s of scriptsFor(settings, place.name, m)) {
        add(`Script for ${monthLabel(m)}: ${s.title}`, `${at(`/videos?month=${m}`)}#${s.id}`, [s.script, s.notes.length > 0 && `Filming notes: ${s.notes.join(" ")}`, s.length && `Length: ${s.length}.`]);
      }
    }

    const until = nextMonth(nextMonth(month));
    add(
      "Marketing calendar",
      at("/calendar"),
      calendarFor(viewer, settings, records, place)
        .filter((i) => i.end >= today && i.date.slice(0, 7) <= until)
        .slice(0, 60)
        .map((i) => `${formatPlanDate(i.date)}${i.end !== i.date ? ` to ${formatPlanDate(i.end)}` : ""}: ${i.title} (${i.kind.toLowerCase()}).${i.note ? ` ${i.note}` : ""}`),
    );
    add(
      "Requests",
      at("/requests"),
      records.requests
        .filter((r) => sameName(r.location, place.name))
        .slice(-20)
        .map((r) => `${r.title} (${r.kind.toLowerCase()}), asked ${formatPlanDate(r.createdOn)}: ${r.status}.${r.owner ? ` ${r.owner} has it.` : ""}${[r.reply, ...records.requestNotes.filter((n) => n.request === r.id && n.side === "HQ").map((n) => n.text)].filter(Boolean).map((t) => ` HQ said: ${t}`).join("")}`),
    );
  } else if (across) {
    for (const m of [month, nextMonth(month)]) {
      for (const s of settings.scripts.filter((x) => x.month === m)) {
        add(`Script for ${monthLabel(m)}: ${s.title}`, `/videos?month=${m}`, [s.script, s.notes.length > 0 && `Filming notes: ${s.notes.join(" ")}`]);
      }
    }
  }

  add("Brand guide: logo", "/brand#logo-heading", [LOGO_RULE, `Logo files: ${LOGO_FILES}`]);
  add("Brand guide: colors", "/brand#color-heading", [COLOR_RULE, ...BRAND_COLORS.map((c) => `${c.name}: hex ${c.hex}, RGB ${c.rgb}, CMYK ${c.cmyk}. ${c.role}.`)]);
  add("Brand guide: typography", "/brand#type-heading", [TYPE_RULE]);
  add("Brand guide: how we sound", "/brand#voice-heading", [
    VOICE_RULE,
    ...VOICE_PAIRS.map((p) => `Write "${p.good}" and not "${p.weak}"`),
    `Words to use: ${WORDS_TO_USE.join("; ")}.`,
    `Words to skip: ${WORDS_TO_SKIP.join("; ")}.`,
  ]);

  const news = settings.announcements.filter((a) => across || isForPlace(a, place));
  add("Announcements", "/", news.slice(0, 20).map((a) => `${a.date ? `${formatPlanDate(a.date)}: ` : ""}${a.title}. ${a.message}`));

  add(
    "Vendors",
    "/vendors",
    records.vendors
      .filter((v) => across || !splitList(v.locations).length || splitList(v.locations).some((l) => sameName(l, viewer.location)))
      .map((v) => `${v.name}, for ${v.what.toLowerCase()}.${v.contact ? ` Contact: ${v.contact}.` : ""}${v.phone ? ` Phone: ${v.phone}.` : ""}${v.email ? ` Email: ${v.email}.` : ""}${v.price ? ` Price notes: ${v.price}` : ""}${v.send ? ` What to send them: ${v.send}` : ""}`),
  );
  add("Order and shop", "/shop", settings.links.map((l) => `${l.title}: ${l.description} ${l.url}`));

  const wrap = currentWrap(records);
  if (wrap.length) add("Vehicle wrap", "/wrap", [`The approved wrap was signed off ${formatPlanDate(wrap[0].approvedOn)}${wrap[0].approvedBy ? ` by ${wrap[0].approvedBy}` : ""}. Files: ${wrap.map((w) => w.name).join(", ")}.${wrap[0].note ? ` ${wrap[0].note}` : ""}`]);
  add("What works", "/what-works", records.winners.map((w) => `${w.title} (${w.kind.toLowerCase()}). Why it worked: ${w.why}${w.how ? ` How to use it: ${w.how}` : ""}`));

  for (const f of Object.values(library.folders)) {
    if (!f.parentId || !f.assetIds.length) continue;
    const files = f.assetIds.map((id) => library.assets[id]).filter((a) => !a.locked);
    // Photo and video file names can have a customer's name in them, so those are only listed once HQ has named them.
    const named = files.filter((a) => !isPhotographic(a) || (a.fileName && a.fileName !== a.name)).map((a) => displayName(a.name) + (a.ext ? ` (${a.ext})` : ""));
    add(`Library: ${folderPath(library, f.id)}`, `/library/${f.id}`, [`${files.length} ${files.length === 1 ? "file" : "files"}. ${f.description ?? ""}`, named.length > 0 && `Files: ${named.slice(0, 80).join(", ")}.`]);
  }
  return sources;
}

const COMMON = new Set("a an and are as at be by can do does for from have how i in is it its me my of on or our should that the their them there this to use we what when where which who why will with you your".split(" "));

const stem = (word: string) => word.replace(/(?:ies)$/, "y").replace(/(?:es|s)$/, "");

/** The passages that share the most words with a question, for when there's no AI key. */
export function searchSources(sources: Source[], question: string, most = 6): { title: string; href: string; passage: string }[] {
  const words = [...new Set((question.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 1 && !COMMON.has(w)).map(stem))];
  if (!words.length) return [];
  return sources
    .flatMap((s) =>
      s.passages.map((passage) => {
        const has = new Set((passage.toLowerCase().match(/[a-z0-9]+/g) ?? []).map(stem));
        const titled = new Set((s.title.toLowerCase().match(/[a-z0-9]+/g) ?? []).map(stem));
        const score = words.reduce((n, w) => n + (has.has(w) ? 2 : 0) + (titled.has(w) ? 1 : 0), 0);
        return { title: s.title, href: s.href, passage, score };
      }),
    )
    .filter((p) => p.score > 1)
    .sort((a, b) => b.score - a.score)
    .slice(0, most)
    .map(({ title, href, passage }) => ({ title, href, passage }));
}
