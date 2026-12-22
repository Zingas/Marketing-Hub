"use server";

import { attempt, field, save, type SaveResult } from "@/lib/admin-action";
import { AiError } from "@/lib/ai";
import { displayName } from "@/lib/assets";
import { getIndex } from "@/lib/drive";
import { date, line } from "@/lib/form";
import { LIBRARY_PRODUCTS, SETTINGS } from "@/lib/library-tags";
import { needsTags } from "@/lib/library-view";
import { changeRecord, getRecordsFresh, putRecord, SheetWriteError } from "@/lib/records";
import { requireAdmin } from "@/lib/session";
import { BATCH, canSuggest, suggest } from "@/lib/suggest";

const PAGE = "/admin/files";
const backTo = (form: FormData) => (/^\/admin\/files(\?|$)/.test(field(form, "back")) ? field(form, "back") : PAGE);

/** HQ's name, tags and end date for one library file. Saving also settles any suggestion on it. */
export async function saveFileAction(form: FormData): Promise<SaveResult> {
  await requireAdmin();
  return save(backTo(form), async () => {
    const asset = (await getIndex()).assets[field(form, "id")];
    if (!asset) throw new SheetWriteError("That file isn't in the library anymore.");
    const typed = line(form, "name", 120).replace(/[\\/]/g, "-");
    const own = displayName(asset.name);
    const products = form.getAll("products").map(String);
    const before = (await getRecordsFresh()).files.find((f) => f.id === asset.id);
    await putRecord("files", asset.id, {
      // Keeping Drive's own name means it still follows a rename in Drive.
      name: typed === own ? "" : typed,
      products: LIBRARY_PRODUCTS.filter((p) => products.includes(p)).join("; "),
      setting: SETTINGS.find((s) => s === field(form, "setting")) ?? "",
      tags: line(form, "tags", 300)
        .split(/[,;]/)
        .map((t) => t.trim())
        .filter(Boolean)
        .join("; "),
      ends: date(form, "ends", "The last day"),
      ...(before?.suggestion === "Waiting" ? { suggestion: "Used" } : {}),
    });
    return `Saved ${typed || own}.`;
  });
}

/** Has the AI look at the next few photos and videos nobody has tagged. */
export async function suggestAction(form: FormData) {
  await requireAdmin();
  await attempt(`${PAGE}?show=suggested`, async () => {
    if (!canSuggest()) throw new SheetWriteError("Suggestions need an AI key first (README → AI).");
    const [index, records] = await Promise.all([getIndex(), getRecordsFresh()]);
    const next = needsTags(index, records, field(form, "folder"))
      .filter((a) => !records.files.some((f) => f.id === a.id && f.suggestion))
      .slice(0, BATCH);
    if (!next.length) return "Every photo and video already has tags or a suggestion.";
    const found = await suggest(next).catch((error) => {
      if (error instanceof AiError) throw new SheetWriteError(error.message);
      throw error;
    });
    for (const s of found) {
      await putRecord("files", s.file, { suggestedName: s.name, suggestedProducts: s.products.join("; "), suggestedSetting: s.setting, suggestion: "Waiting" });
    }
    const missed = next.length - found.length;
    return `${found.length} ${found.length === 1 ? "suggestion is" : "suggestions are"} ready to check.${missed ? ` ${missed} couldn't be looked at.` : ""}`;
  });
}

export async function settleAction(form: FormData) {
  await requireAdmin();
  await attempt(backTo(form), async () => {
    const use = field(form, "op") === "use";
    const ids = form.getAll("id").map(String).slice(0, 24);
    let count = 0;
    for (const id of ids) {
      await changeRecord("files", id, (f) => {
        if (f.suggestion !== "Waiting") return {};
        count++;
        // Anything HQ already typed wins over the suggestion.
        return use
          ? { name: f.name || f.suggestedName, products: f.products || f.suggestedProducts, setting: f.setting || f.suggestedSetting, suggestion: "Used" }
          : { suggestion: "Dismissed" };
      });
    }
    return use ? `Approved ${count}. The new ${count === 1 ? "name and tags are" : "names and tags are"} in the library.` : `Dismissed ${count}.`;
  });
}
