"use client";

import Link from "next/link";
import { useState } from "react";
import { monthLabel } from "@/lib/months";
import { BLANKS, fillText, hasBlanks } from "@/lib/script-fill";
import type { Script } from "@/lib/types";
import { SaveForm } from "./SaveForm";
import { ScriptCopy } from "./ScriptCopy";

interface Props {
  action: (form: FormData) => Promise<{ error: string } | void>;
  /** What the form starts with: the script being edited, a copy of another, or a blank one. */
  start: Pick<Script, "month" | "title" | "script" | "notes" | "length" | "exampleUrl" | "locations" | "draft">;
  /** Set when editing an existing script. */
  editing: string;
  months: string[];
  /** Every active location, plus any the script already names. */
  locations: { name: string; displayName: string; town: string; neighborhood: string }[];
  cancelHref: string;
}

const WORDS_PER_SECOND = 2.5;

function readingTime(text: string) {
  const words = text.split(/\s+/).filter(Boolean).length;
  if (!words) return "";
  const seconds = Math.max(5, Math.round(words / WORDS_PER_SECOND / 5) * 5);
  return `${words} ${words === 1 ? "word" : "words"}, about ${seconds} seconds read aloud.`;
}

const lines = (text: string) =>
  text
    .split(/\n+/)
    .map((l) => l.replace(/^[-•*]\s*/, "").trim())
    .filter(Boolean);

export function ScriptEditor({ action, start, editing, months, locations, cancelHref }: Props) {
  const [some, setSome] = useState(start.locations.length > 0);
  const [draft, setDraft] = useState({
    title: start.title,
    script: start.script,
    notes: start.notes.join("\n"),
    length: start.length,
    exampleUrl: start.exampleUrl ?? "",
  });
  const [example, setExample] = useState("");
  const blanks = hasBlanks({ title: draft.title, script: draft.script, notes: [draft.notes] });
  const place = locations.find((l) => l.name === example) ?? locations.find((l) => start.locations.includes(l.name)) ?? locations[0];
  const fill = (text: string) => (place ? fillText(text, place) : text);
  const live = Boolean(editing) && !start.draft;

  return (
    <div className="editor">
      <SaveForm
        action={action}
        guard
        className="form-card"
        onEdit={(form) => {
          const data = new FormData(form);
          const text = (key: string) => String(data.get(key) ?? "");
          setDraft({ title: text("title"), script: text("script"), notes: text("notes"), length: text("length"), exampleUrl: text("exampleUrl") });
        }}
      >
        <input type="hidden" name="ref" value={editing} />
        <div className="field">
          <label htmlFor="s-title">Title</label>
          <input id="s-title" name="title" required maxLength={80} defaultValue={start.title} placeholder="Afternoon glare, fixed" autoComplete="off" />
        </div>
        <div className="field-row">
          <div className="field">
            <label htmlFor="s-month">Month</label>
            <select id="s-month" name="month" defaultValue={start.month}>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="s-length">Video length</label>
            <input id="s-length" name="length" maxLength={60} defaultValue={start.length} placeholder="30 seconds" autoComplete="off" />
          </div>
        </div>

        <fieldset className="field audience">
          <legend>Who films it</legend>
          <label className="choice">
            <input type="radio" name="audience" value="all" checked={!some} onChange={() => setSome(false)} /> Every location
          </label>
          <label className="choice">
            <input type="radio" name="audience" value="some" checked={some} onChange={() => setSome(true)} /> Only the locations I pick
          </label>
          <div className="location-picks" hidden={!some}>
            {locations.length === 0 && <p className="muted small">Add a location first.</p>}
            {locations.map((l) => (
              <label key={l.name} className="choice">
                <input
                  type="checkbox"
                  name="locations"
                  value={l.name}
                  defaultChecked={start.locations.some((s) => s.toLowerCase() === l.name.toLowerCase())}
                />{" "}
                {l.displayName}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="field">
          <label htmlFor="s-script">Script</label>
          <textarea id="s-script" name="script" rows={9} maxLength={10000} defaultValue={start.script} aria-describedby="s-script-hint" />
          <p className="hint" id="s-script-hint">
            What to say on camera. Start a new line for each beat. {readingTime(draft.script)}
          </p>
          <p className="hint">
            {BLANKS.map(({ blank, means }, i) => (
              <span key={blank}>
                {i ? " " : "Fills itself in for each location: "}
                <code>{blank}</code> becomes {means}
                {i === BLANKS.length - 1 ? "." : ","}
              </span>
            ))}{" "}
            They work in the title and filming tips too.
          </p>
        </div>
        <div className="field">
          <label htmlFor="s-notes">How to film it</label>
          <textarea id="s-notes" name="notes" rows={5} maxLength={10000} defaultValue={start.notes.join("\n")} aria-describedby="s-notes-hint" />
          <p className="hint" id="s-notes-hint">
            One tip per line. Each line becomes a bullet.
          </p>
        </div>
        <div className="field">
          <label htmlFor="s-example">Example video link (optional)</label>
          <input id="s-example" name="exampleUrl" type="url" defaultValue={start.exampleUrl ?? ""} placeholder="https://" autoComplete="off" />
        </div>

        <div className="form-actions">
          <button type="submit" name="intent" value="publish" className="button gold">
            {live ? "Save changes" : "Publish"}
          </button>
          <button type="submit" name="intent" value="draft" className="button secondary">
            {live ? "Save and move to drafts" : "Save as draft"}
          </button>
          <Link href={cancelHref} className="button secondary">
            Cancel
          </Link>
        </div>
        <p className="hint">Locations see published scripts within about 5 minutes. Drafts stay with HQ.</p>
      </SaveForm>

      <section className="script-preview" aria-label="Preview">
        <p className="ov-sub">What the location sees</p>
        {blanks && locations.length > 0 && (
          <p className="preview-as">
            <label htmlFor="s-example-place">Filled in for</label>
            <select id="s-example-place" value={place?.name ?? ""} onChange={(e) => setExample(e.target.value)}>
              {locations.map((l) => (
                <option key={l.name} value={l.name}>
                  {l.displayName}
                </option>
              ))}
            </select>
          </p>
        )}
        <div className="script-copy">
          <ScriptCopy
            title={fill(draft.title) || "Your title"}
            length={draft.length}
            script={fill(draft.script.trim())}
            notes={lines(fill(draft.notes))}
            exampleUrl={/^https?:\/\//.test(draft.exampleUrl) ? draft.exampleUrl : undefined}
          />
        </div>
      </section>
    </div>
  );
}
