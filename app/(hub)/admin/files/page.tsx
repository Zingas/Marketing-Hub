import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { displayName } from "@/lib/assets";
import { formatPlanDate, today } from "@/lib/dates";
import { categories, folderPath, getIndex } from "@/lib/drive";
import { LIBRARY_PRODUCTS, SETTINGS } from "@/lib/library-tags";
import { hasEnded, isUnder, needsTags } from "@/lib/library-view";
import { splitList } from "@/lib/names";
import { getRecords, recordsEnabled } from "@/lib/records";
import { requireAdmin } from "@/lib/session";
import { BATCH, canSuggest } from "@/lib/suggest";
import type { Rec } from "@/lib/tables";
import type { Asset } from "@/lib/types";
import { saveFileAction, settleAction, suggestAction } from "./actions";

export const metadata: Metadata = { title: "Library names and tags" };
// Looking at a batch of pictures takes a while.
export const maxDuration = 120;

type Props = { searchParams: Promise<{ show?: string; folder?: string; q?: string; page?: string; notice?: string; error?: string }> };

const PER_PAGE = 24;
const VIEWS = [
  { key: "", label: "All files" },
  { key: "untagged", label: "Not tagged yet" },
  { key: "suggested", label: "Suggestions" },
  { key: "ending", label: "With an end date" },
] as const;

function FileFields({ asset, details }: { asset: Asset; details?: Rec<"files"> }) {
  const id = asset.id;
  const waiting = details?.suggestion === "Waiting";
  const products = splitList(details?.products || (waiting ? details.suggestedProducts : ""));
  const setting = details?.setting || (waiting ? details.suggestedSetting : "");
  return (
    <>
      <div className="field">
        <label htmlFor={`${id}-name`}>Name in the hub</label>
        <input id={`${id}-name`} name="name" maxLength={120} defaultValue={details?.name || (waiting ? details.suggestedName : "") || displayName(asset.name)} autoComplete="off" />
        <p className="hint">In Drive: {asset.name}. Its name there doesn&rsquo;t change.</p>
      </div>
      <fieldset className="field">
        <legend>Products</legend>
        <div className="location-picks">
          {LIBRARY_PRODUCTS.map((p) => (
            <label key={p} className="choice">
              <input type="checkbox" name="products" value={p} defaultChecked={products.includes(p)} /> {p}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field-row three">
        <div className="field">
          <label htmlFor={`${id}-setting`}>Setting</label>
          <select id={`${id}-setting`} name="setting" defaultValue={setting}>
            <option value="">Not set</option>
            {SETTINGS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-tags`}>Other tags</label>
          <input id={`${id}-tags`} name="tags" maxLength={300} defaultValue={splitList(details?.tags ?? "").join(", ")} placeholder="dusk, before and after" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-ends`}>Last day to use it</label>
          <input id={`${id}-ends`} name="ends" type="date" defaultValue={details?.ends ?? ""} />
          <p className="hint">It leaves the library the next day. The file stays in Drive.</p>
        </div>
      </div>
    </>
  );
}

export default async function FilesPage({ searchParams }: Props) {
  await requireAdmin();
  const [params, index, records] = await Promise.all([searchParams, getIndex(), getRecords()]);
  const now = today();
  const show = VIEWS.find((v) => v.key === params.show)?.key ?? "";
  const cats = categories(index);
  const folder = cats.find((c) => c.id === params.folder)?.id ?? "";
  const query = (params.q ?? "").trim().toLowerCase().slice(0, 100);
  const details = new Map(records.files.map((f) => [f.id, f]));
  const here = Object.values(index.assets).filter((a) => !folder || isUnder(index, a.folderId, folder));
  const untagged = needsTags(index, records, folder);
  const fresh = untagged.filter((a) => !details.get(a.id)?.suggestion).length;
  const views: Record<string, Asset[]> = {
    "": here,
    untagged,
    suggested: here.filter((a) => details.get(a.id)?.suggestion === "Waiting"),
    ending: here.filter((a) => details.get(a.id)?.ends).sort((a, b) => details.get(a.id)!.ends.localeCompare(details.get(b.id)!.ends)),
  };
  const matches = views[show].filter((a) => !query || `${a.name} ${details.get(a.id)?.name ?? ""} ${folderPath(index, a.folderId)}`.toLowerCase().includes(query));
  if (show !== "ending") matches.sort((a, b) => folderPath(index, a.folderId).localeCompare(folderPath(index, b.folderId)) || a.name.localeCompare(b.name));
  const pages = Math.max(1, Math.ceil(matches.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(params.page) || 1));
  const list = matches.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const href = (change: { show?: string; page?: number }) => {
    const next = { show, folder, q: query, page: 1, ...change };
    const q = new URLSearchParams(Object.entries(next).flatMap(([k, v]) => (v && v !== 1 ? [[k, String(v)]] : []))).toString();
    return `/admin/files${q ? `?${q}` : ""}`;
  };
  const thisPage = href({ page });
  const canSave = recordsEnabled();

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>Library names and tags</h1>
        <p>Give files clear names, say what product and setting they show, and set an end date on offers and catalogs. Search and filters use all of it.</p>
      </div>
      <Notice notice={params.notice} error={params.error} />
      {!canSave && <p className="warn">Names and tags need the private records sheet first (README → Private records).</p>}

      <div className="toolbar">
        <nav className="filters" aria-label="Show">
          {VIEWS.map((v) => (
            <Link key={v.key} className="filter" href={href({ show: v.key })} aria-current={show === v.key ? "true" : undefined}>
              {v.label} ({views[v.key].length})
            </Link>
          ))}
        </nav>
        <form action="/admin/files" className="location-picker">
          {show && <input type="hidden" name="show" value={show} />}
          <label htmlFor="file-folder" className="visually-hidden">
            Folder
          </label>
          <select id="file-folder" name="folder" defaultValue={folder}>
            <option value="">Every folder</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <label htmlFor="file-q" className="visually-hidden">
            Name
          </label>
          <input id="file-q" name="q" type="search" defaultValue={query} placeholder="Name" />
          <button type="submit" className="button secondary">
            Show
          </button>
        </form>
      </div>

      {canSave && show === "untagged" && fresh > 0 && (
        <div className="setup-note">
          {canSuggest() ? (
            <form action={suggestAction}>
              <input type="hidden" name="folder" value={folder} />
              <p>AI can look at the next {Math.min(BATCH, fresh)} and suggest a name, products and a setting for each. Nothing changes until you approve it.</p>
              <button type="submit" className="button gold">
                Suggest tags for the next {Math.min(BATCH, fresh)}
              </button>
            </form>
          ) : (
            <p>AI can suggest names and tags for these once HQ adds an AI key in Vercel (README → AI). You can still tag them by hand.</p>
          )}
        </div>
      )}
      {canSave && show === "suggested" && list.length > 1 && (
        <form action={settleAction} className="setup-note">
          <input type="hidden" name="op" value="use" />
          <input type="hidden" name="back" value={href({ show: "suggested" })} />
          {list.map((a) => (
            <input key={a.id} type="hidden" name="id" value={a.id} />
          ))}
          <p>Look them over, fix any that are off, then approve the rest together.</p>
          <ConfirmButton className="button" message={`Approve all ${list.length} suggestions on this page?`}>
            Approve all {list.length} on this page
          </ConfirmButton>
        </form>
      )}

      {list.length === 0 ? (
        <p className="muted">{show === "suggested" ? "No suggestions waiting." : show === "untagged" ? "Every photo and video here is tagged." : "No files match."}</p>
      ) : (
        <ul className="record-list file-list">
          {list.map((a) => {
            const d = details.get(a.id);
            const waiting = d?.suggestion === "Waiting";
            const gone = hasEnded(d?.ends, now);
            const label = d?.name || displayName(a.name);
            const tags = [...splitList(d?.products ?? ""), d?.setting, ...splitList(d?.tags ?? "")].filter(Boolean);
            return (
              <li key={`${a.id}-${d?.ref ?? ""}`}>
                <div className="record">
                  {a.thumbnailLink ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/files/${a.id}/thumbnail?s=400`} alt="" loading="lazy" className="file-thumb" />
                  ) : (
                    <span className="file-thumb thumb-fallback">{a.ext.toUpperCase()}</span>
                  )}
                  <span className="person">
                    <strong>{label}</strong>
                    <span className="muted small">{[folderPath(index, a.folderId), a.ext.toUpperCase()].filter(Boolean).join(", ")}</span>
                    {waiting ? (
                      <span className="record-text">
                        Suggested: <strong>{d!.suggestedName}</strong>
                        {[...splitList(d!.suggestedProducts), d!.suggestedSetting].filter(Boolean).length ? `, ${[...splitList(d!.suggestedProducts), d!.suggestedSetting].filter(Boolean).join(", ")}` : ""}
                      </span>
                    ) : (
                      tags.length > 0 && <span className="small">{tags.join(", ")}</span>
                    )}
                  </span>
                  <span className="record-meta">
                    {d?.ends && <span className={`pill${gone ? "" : " gold"}`}>{gone ? "Left the library" : `Until ${formatPlanDate(d.ends, "short")}`}</span>}
                    {waiting && (
                      <form action={settleAction} className="inline-ops">
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="back" value={thisPage} />
                        <button type="submit" name="op" value="use" className="button">
                          Approve<span className="visually-hidden"> {d!.suggestedName}</span>
                        </button>
                        <button type="submit" name="op" value="dismiss" className="link-button">
                          Dismiss
                        </button>
                      </form>
                    )}
                  </span>
                </div>
                {canSave && (
                  <details className="edit-row">
                    <summary>
                      Name and tags<span className="visually-hidden"> for {label}</span>
                    </summary>
                    <SaveForm action={saveFileAction}>
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="back" value={thisPage} />
                      <FileFields asset={a} details={d} />
                      <button type="submit" className="button">
                        Save
                      </button>
                    </SaveForm>
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {pages > 1 && (
        <nav className="month-step" aria-label="Pages">
          {page > 1 ? <Link href={href({ page: page - 1 })}>Previous</Link> : <span />}
          <strong>
            Page {page} of {pages}
          </strong>
          {page < pages ? <Link href={href({ page: page + 1 })}>Next</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
