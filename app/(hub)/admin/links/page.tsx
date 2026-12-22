import type { Metadata } from "next";
import Link from "next/link";
import { ConfirmButton } from "@/components/ConfirmButton";
import { MoveButtons } from "@/components/MoveButtons";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { requireAdmin } from "@/lib/session";
import { getSettingsForAdmin } from "@/lib/settings";
import type { HubLink } from "@/lib/types";
import { deleteLinkAction, moveLinkAction, saveLinkAction } from "./actions";

export const metadata: Metadata = { title: "Links" };

type Props = { searchParams: Promise<{ notice?: string; error?: string }> };

function Fields({ id, item, section }: { id: string; item?: HubLink; section: string }) {
  return (
    <>
      <input type="hidden" name="ref" value={item?.ref ?? ""} />
      <div className="field-row">
        <div className="field">
          <label htmlFor={`${id}-title`}>Title</label>
          <input id={`${id}-title`} name="title" required maxLength={120} defaultValue={item?.title ?? ""} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${id}-section`}>Section</label>
          <input id={`${id}-section`} name="section" list="link-sections" maxLength={60} defaultValue={item?.section ?? section} autoComplete="off" />
          <p className="hint">Pick one, or type a new heading.</p>
        </div>
      </div>
      <div className="field">
        <label htmlFor={`${id}-url`}>Web address</label>
        <input id={`${id}-url`} name="url" type="url" required placeholder="https://" defaultValue={item?.url ?? ""} autoComplete="off" />
      </div>
      <div className="field">
        <label htmlFor={`${id}-description`}>Description</label>
        <textarea id={`${id}-description`} name="description" rows={2} maxLength={500} defaultValue={item?.description ?? ""} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-button`}>Button text</label>
        <input id={`${id}-button`} name="buttonLabel" maxLength={60} defaultValue={item?.buttonLabel ?? ""} placeholder="Open the print store" autoComplete="off" />
      </div>
    </>
  );
}

export default async function LinksPage({ searchParams }: Props) {
  await requireAdmin();
  const [params, { links }] = await Promise.all([searchParams, getSettingsForAdmin()]);
  const sections = [...new Set(links.map((l) => l.section))];

  return (
    <div className="wrap narrow">
      <div className="page-head">
        <h1>Links</h1>
        <p>
          The stores, vendors and forms on <Link href="/shop">Order &amp; shop</Link>, grouped by section.
        </p>
      </div>
      <Notice notice={params.notice} error={params.error} />
      <datalist id="link-sections">
        {sections.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <details className="edit-panel" open={links.length === 0} key={`add-${links.length}`}>
        <summary>Add a link</summary>
        <SaveForm action={saveLinkAction}>
          <Fields id="new" section={sections[0] ?? "Order & shop"} />
          <button type="submit" className="button gold">
            Add link
          </button>
        </SaveForm>
      </details>

      {sections.map((section) => {
        const list = links.filter((l) => l.section === section);
        return (
          <section key={section} aria-label={section}>
            <h2 className="ov-sub">{section}</h2>
            <ul className="record-list">
              {list.map((l, i) => (
                <li key={l.ref}>
                  <div className="record">
                    <MoveButtons action={moveLinkAction} refId={l.ref} name={l.title} previous={list[i - 1]?.ref} next={list[i + 1]?.ref} />
                    <span className="person">
                      <strong>{l.title}</strong>
                      <a href={l.url} target="_blank" rel="noreferrer" className="muted small record-url">
                        {l.url}
                      </a>
                      <span className="record-text">{l.description}</span>
                    </span>
                  </div>
                  <details className="edit-row">
                    <summary>
                      Edit<span className="visually-hidden"> {l.title}</span>
                    </summary>
                    <SaveForm action={saveLinkAction}>
                      <Fields id={l.ref} item={l} section={section} />
                      <button type="submit" className="button">
                        Save
                      </button>
                    </SaveForm>
                    <form action={deleteLinkAction} className="remove-form">
                      <input type="hidden" name="ref" value={l.ref} />
                      <ConfirmButton className="link-button danger" message={`Delete "${l.title}"?`}>
                        Delete
                      </ConfirmButton>
                    </form>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
