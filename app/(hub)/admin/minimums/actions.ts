"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { line, money, needed, pick, text, whole } from "@/lib/form";
import { parseRules } from "@/lib/fund";
import { addRecord, changeRecord, dropRecord, getRecordsFresh, putRecord, SheetWriteError } from "@/lib/records";
import { requireAdmin } from "@/lib/session";

const PAGE = "/admin/minimums";

function percent(form: FormData, key: string, label: string): string {
  const raw = line(form, key, 10).replace(/%/g, "").trim();
  if (raw && (!/^\d{1,3}(\.\d+)?$/.test(raw) || Number(raw) > 100)) throw new SheetWriteError(`${label} should be a percent from 0 to 100.`);
  return raw;
}

export async function saveRuleAction(form: FormData): Promise<SaveResult> {
  await requireAdmin();
  return save(PAGE, async () => {
    const from = whole(form, "from", "The first month", 240);
    const to = whole(form, "to", "The last month", 240);
    if (!from) throw new SheetWriteError("Say which month it starts in. The launch month is 1, and the month before is 0.");
    if (to && Number(to) < Number(from)) throw new SheetWriteError("The last month is before the first one.");
    const rule = {
      name: needed(form, "name", "Give it a name, like Launch window.", 80),
      from,
      to,
      basis: pick(form, "basis", ["period", "month"] as const, "period"),
      digital: money(form, "digital", "Paid media"),
      local: money(form, "local", "Local marketing"),
      total: money(form, "total", "The total"),
      percent: percent(form, "percent", "The share of net revenue"),
    };
    if (!rule.digital && !rule.local && !rule.total && !rule.percent) throw new SheetWriteError("Enter at least one minimum.");
    const id = field(form, "id");
    if (id) await changeRecord("rules", id, rule, field(form, "ref"));
    else await addRecord("rules", rule);
    return `Saved ${rule.name}. Every location's fund now checks against it.`;
  });
}

export async function removeRuleAction(form: FormData) {
  await requireAdmin();
  await attempt(PAGE, async () => `Removed ${(await dropRecord("rules", field(form, "id"))).name}.`);
}

export async function saveStepAction(form: FormData): Promise<SaveResult> {
  await requireAdmin();
  return save(PAGE, async () => {
    const second = percent(form, "second", "The second territory");
    const more = percent(form, "more", "Each territory after that");
    if (!second || !more) throw new SheetWriteError("Fill in both. Use 100 if every territory counts in full.");
    await putRecord("options", "territory.second", { value: second });
    await putRecord("options", "territory.more", { value: more });
    return "Saved how extra territories count.";
  });
}

/** Replaces every minimum with a pasted list. */
export async function pasteRulesAction(form: FormData): Promise<SaveResult> {
  await requireAdmin();
  return save(PAGE, async () => {
    let pasted;
    try {
      pasted = parseRules(text(form, "rows", 6000));
    } catch (error) {
      throw new SheetWriteError((error as Error).message);
    }
    const old = (await getRecordsFresh()).rules;
    // New ones go in first, so a problem halfway never leaves locations without a minimum.
    for (const rule of pasted.rules) await addRecord("rules", rule);
    for (const rule of old) await dropRecord("rules", rule.id);
    if (pasted.second !== null) await putRecord("options", "territory.second", { value: pasted.second });
    if (pasted.more !== null) await putRecord("options", "territory.more", { value: pasted.more });
    return `Saved ${pasted.rules.length} ${pasted.rules.length === 1 ? "minimum" : "minimums"}. Check them below against the franchise agreement.`;
  });
}
