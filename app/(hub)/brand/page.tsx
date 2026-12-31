import type { Metadata } from "next";
import Link from "next/link";
import { AssetGrid } from "@/components/AssetGrid";
import { Logo } from "@/components/Logo";
import { Shelf } from "@/components/Shelf";
import { Swatches } from "@/components/Swatches";
import { COLOR_RULE, LOGO_FILES, LOGO_RULE, TYPE_RULE, VOICE_PAIRS, VOICE_RULE, WORDS_TO_SKIP, WORDS_TO_USE } from "@/lib/brand";
import { isDemo } from "@/lib/config";
import { getLibrary, savedFiles } from "@/lib/library";
import { sharedLogoFolder } from "@/lib/library-view";
import { docsEnabled, readShelf } from "@/lib/location-files";
import { can } from "@/lib/permissions";
import { openToolkit } from "@/lib/place";

export const metadata: Metadata = { title: "Brand" };

type Props = { searchParams: Promise<{ location?: string }> };

export default async function BrandPage({ searchParams }: Props) {
  const { viewer, settings, place, canSwitch } = await openToolkit((await searchParams).location);
  const [index, saved, own] = await Promise.all([getLibrary(), savedFiles(viewer), place && docsEnabled() ? readShelf(place.name) : []]);
  const logoFolder = sharedLogoFolder(index, settings.locations.flatMap((l) => [l.name, l.displayName]));
  const logoFiles = logoFolder ? logoFolder.assetIds.map((id) => index.assets[id]) : [];

  return (
    <div className="wrap">
      <div className="page-head">
        <h1>Brand</h1>
        <p>The quick version of the brand guide: which logo to use, the exact colors, and how Zinga&rsquo;s sounds. When in doubt, ask before you print.</p>
      </div>

      <section className="brand-section" aria-labelledby="logo-heading">
        <h2 id="logo-heading">Logo</h2>
        <p>{LOGO_RULE}</p>
        <div className="logo-row">
          <figure className="logo-card dark" style={{ margin: 0 }}>
            <div className="logo-stage">
              <Logo markColor="#B08D57" />
            </div>
            <figcaption>Primary: gold mark on Deep Shade</figcaption>
          </figure>
          <figure className="logo-card light" style={{ margin: 0 }}>
            <div className="logo-stage">
              <Logo markColor="#B08D57" />
            </div>
            <figcaption>On white: dark wordmark, gold mark</figcaption>
          </figure>
          <figure className="logo-card daylight" style={{ margin: 0 }}>
            <div className="logo-stage">
              <Logo />
            </div>
            <figcaption>One color: Deep Shade only</figcaption>
          </figure>
        </div>
      </section>

      {docsEnabled() && <Shelf className="brand-section" files={own} place={place} settings={settings} canSwitch={canSwitch} canEdit={can(viewer, "hq")} action="/brand" />}

      {logoFiles.length > 0 && (
        <section className="brand-section" aria-labelledby="logo-files-heading">
          <h2 id="logo-files-heading">Logo files shared with every location</h2>
          <p>
            {LOGO_FILES}{" "}
            {logoFolder && <Link href={`/library/${logoFolder.id}`}>See the whole folder</Link>}
          </p>
          <AssetGrid assets={logoFiles} canStream={!isDemo} isAdmin={can(viewer, "hq")} saved={saved} />
        </section>
      )}

      <section className="brand-section" aria-labelledby="color-heading">
        <h2 id="color-heading">Colors</h2>
        <p>Click a color to copy its hex code. {COLOR_RULE}</p>
        <Swatches />
      </section>

      <section className="brand-section" aria-labelledby="type-heading">
        <h2 id="type-heading">Typography</h2>
        <p>{TYPE_RULE}</p>
        <dl className="type-specimens">
          <div className="specimen">
            <dt>
              <strong>Essonnes Display Bold</strong>
              <span>Headlines, hero text, taglines</span>
            </dt>
            <dd style={{ fontFamily: "var(--font-display)", fontSize: "2.4rem", fontWeight: 700, lineHeight: 1.1 }}>Expertly shaded.</dd>
          </div>
          <div className="specimen">
            <dt>
              <strong>Essonnes Display Regular</strong>
              <span>Subheads and pull quotes</span>
            </dt>
            <dd style={{ fontFamily: "var(--font-display)", fontSize: "1.6rem", lineHeight: 1.2 }}>Enjoy every space, every season.</dd>
          </div>
          <div className="specimen">
            <dt>
              <strong>Alfabet</strong>
              <span>Body copy, labels, captions</span>
            </dt>
            <dd style={{ maxWidth: "60ch" }}>Better light, less glare. Shading planned around how you live, inside and out, and installed cleanly by people who do it every day.</dd>
          </div>
        </dl>
      </section>

      <section className="brand-section" aria-labelledby="voice-heading" style={{ paddingBottom: 80 }}>
        <h2 id="voice-heading">How we sound</h2>
        <p>{VOICE_RULE}</p>
        <div className="voice">
          <div>
            <h3>Write it like this</h3>
            {VOICE_PAIRS.map((p) => (
              <div key={p.good} className="pair">
                <p>{p.good}</p>
                <p>
                  <span className="visually-hidden">Not: </span>
                  {p.weak}
                </p>
              </div>
            ))}
          </div>
          <div>
            <h3>Words to use</h3>
            <ul>
              {WORDS_TO_USE.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3>Words to skip</h3>
            <ul>
              {WORDS_TO_SKIP.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
