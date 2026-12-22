import type { Metadata } from "next";
import Link from "next/link";
import { AssetGrid } from "@/components/AssetGrid";
import { SubfolderList } from "@/components/SubfolderList";
import { KIND_FILTERS } from "@/lib/assets";
import { isDemo } from "@/lib/config";
import { folderPath, searchIndex } from "@/lib/drive";
import { getLibrary, savedFiles } from "@/lib/library";
import { LIBRARY_PRODUCTS, SETTINGS } from "@/lib/library-tags";
import { can } from "@/lib/permissions";
import { requireViewer } from "@/lib/session";

export const metadata: Metadata = { title: "Search" };

type Props = { searchParams: Promise<{ q?: string; type?: string; product?: string; setting?: string }> };

export default async function SearchPage({ searchParams }: Props) {
  const viewer = await requireViewer();
  const [params, index, saved] = await Promise.all([searchParams, getLibrary(), savedFiles(viewer)]);
  const query = (params.q ?? "").trim().slice(0, 200);
  const all = Object.values(index.assets);
  // Only offer what HQ has actually tagged something with.
  const products = LIBRARY_PRODUCTS.filter((p) => all.some((a) => a.products?.includes(p)));
  const settings = SETTINGS.filter((s) => all.some((a) => a.setting === s));
  const kind = KIND_FILTERS.find((f) => f.kind === params.type)?.kind;
  const product = products.find((p) => p === params.product);
  const setting = settings.find((s) => s === params.setting);
  const looking = Boolean(query || product || setting);

  const { assets, folders } = searchIndex(index, query, { kind: looking ? kind : undefined, product, setting });
  const withPaths = assets.slice(0, 300).map((a) => ({ ...a, path: folderPath(index, a.folderId) }));
  const href = (t?: string) => `/search?${new URLSearchParams({ ...(query ? { q: query } : {}), ...(product ? { product } : {}), ...(setting ? { setting } : {}), ...(t ? { type: t } : {}) })}`;
  const named = [query && `“${query}”`, product, setting].filter(Boolean).join(", ");

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>{looking ? `Results for ${named}` : "Search the library"}</h1>
        {!looking && (
          <p>
            Search by file name, product or folder, like &ldquo;vertical logo&rdquo; or &ldquo;awning&rdquo;.
          </p>
        )}
        <form action="/search" role="search" className="search-form">
          <div className="hero-search">
            <label htmlFor="search-q" className="visually-hidden">
              Search the library
            </label>
            <input id="search-q" name="q" type="search" defaultValue={query} placeholder="Logos, photos, print files" />
            {kind && <input type="hidden" name="type" value={kind} />}
            <button type="submit">Search</button>
          </div>
          {(products.length > 0 || settings.length > 0) && (
            <div className="field-row">
              {products.length > 0 && (
                <div className="field">
                  <label htmlFor="search-product">Product</label>
                  <select id="search-product" name="product" defaultValue={product ?? ""}>
                    <option value="">Any product</option>
                    {products.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </div>
              )}
              {settings.length > 0 && (
                <div className="field">
                  <label htmlFor="search-setting">Setting</label>
                  <select id="search-setting" name="setting" defaultValue={setting ?? ""}>
                    <option value="">Anywhere</option>
                    {settings.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}
        </form>
      </div>

      {looking && (
        <>
          {!kind && !product && !setting && <SubfolderList folders={folders} />}
          <div className="toolbar">
            <nav className="filters" aria-label="Filter by type">
              <Link className="filter" href={href()} aria-current={!kind ? "true" : undefined}>
                All
              </Link>
              {KIND_FILTERS.map((f) => (
                <Link key={f.kind} className="filter" href={href(f.kind)} aria-current={kind === f.kind ? "true" : undefined}>
                  {f.label}
                </Link>
              ))}
            </nav>
            <span className="count">
              {assets.length} {assets.length === 1 ? "file" : "files"}
              {assets.length > withPaths.length ? `, showing the first ${withPaths.length}` : ""}
            </span>
          </div>
          {withPaths.length ? (
            <AssetGrid key={href(kind)} assets={withPaths} canStream={!isDemo} isAdmin={can(viewer, "hq")} saved={saved} />
          ) : (
            <div className="empty">
              <h2>No files match {named}</h2>
              <p>Try a shorter word, like &ldquo;logo&rdquo; instead of &ldquo;horizontal gold logo&rdquo;, or browse the library by folder.</p>
              <Link className="button secondary" href="/library">
                Browse the library
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
