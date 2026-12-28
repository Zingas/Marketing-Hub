import type { Metadata } from "next";
import { ConfirmButton } from "@/components/ConfirmButton";
import { Notice } from "@/components/Notice";
import { SaveForm } from "@/components/SaveForm";
import { isDemo } from "@/lib/config";
import { formatPlanDate } from "@/lib/dates";
import { findLocation } from "@/lib/locations";
import { emailEnabled } from "@/lib/mailer";
import { EMAIL_KINDS, sendsItself, type EmailKind } from "@/lib/outbox";
import { getRecords } from "@/lib/records";
import { requireAdmin } from "@/lib/session";
import { getSettingsForAdmin } from "@/lib/settings";
import { autoSendAction, emailAction, setAsideAction } from "./actions";

export const metadata: Metadata = { title: "Emails" };

type Props = { searchParams: Promise<{ notice?: string; error?: string }> };

const WHEN: Record<EmailKind, string> = {
  scripts: "When you publish scripts. One email for each location, with that month's list and a link to film them.",
  reshoot: "When you ask for a reshoot. Your note goes to the owner with a link to the clip.",
  report: "On the first of the month. Tells each open location its one-page report is ready.",
  request: "When a location asks something or writes back. Goes to whoever has it, so the team knows to answer.",
  answer: "When you answer or close a request. Goes to the person who asked.",
};

export default async function EmailsPage({ searchParams }: Props) {
  await requireAdmin();
  const [params, settings, records] = await Promise.all([searchParams, getSettingsForAdmin(), getRecords()]);
  const waiting = records.outbox.filter((e) => e.status === "Waiting" || e.status === "Failed").reverse();
  const done = records.outbox.filter((e) => !waiting.includes(e)).reverse().slice(0, 30);
  const placeName = (name: string) => findLocation(settings, name)?.displayName ?? name;
  const kindLabel = (kind: string) => EMAIL_KINDS[kind as EmailKind] ?? kind;

  return (
    <div className="wrap narrow">
      <div className="page-head">
        <h1>Emails</h1>
        <p>The hub writes these for you. Nothing goes out until you press Send, unless you turn that on for a kind of email below.</p>
      </div>
      <Notice notice={params.notice} error={params.error} />

      {!emailEnabled() && (
        <p className="notice error">
          Sending isn&rsquo;t set up yet, so emails only collect here. It needs a SendGrid key and a From address in Vercel (README → Email).
        </p>
      )}
      {isDemo && <p className="muted small">Demo mode: pressing Send marks the email as sent, but nothing really goes out.</p>}

      <h2 className="list-title">
        Waiting for you <span className="count">{waiting.length || ""}</span>
      </h2>
      {waiting.length === 0 ? (
        <p className="muted">Nothing waiting. Publish scripts or ask for a reshoot and the email shows up here.</p>
      ) : (
        <ul className="record-list">
          {waiting.map((e) => (
            <li key={e.ref}>
              <div className="record">
                <span className="person">
                  <strong>{e.subject}</strong>
                  <span className="muted small">
                    {placeName(e.location)}, to {e.to || "nobody yet"}
                  </span>
                  {e.status === "Failed" && <span className="warn small">It didn&rsquo;t go out. {e.problem}</span>}
                </span>
                <span className="record-meta">
                  <span className="pill">{kindLabel(e.kind)}</span>
                </span>
              </div>
              <details className="edit-row">
                <summary>
                  Read and send<span className="visually-hidden">: {e.subject}, {placeName(e.location)}</span>
                </summary>
                <SaveForm action={emailAction}>
                  <input type="hidden" name="id" value={e.id} />
                  <input type="hidden" name="ref" value={e.ref} />
                  <div className="field">
                    <label htmlFor={`${e.id}-to`}>To</label>
                    <input id={`${e.id}-to`} name="to" defaultValue={e.to} autoComplete="off" />
                    <p className="hint">Separate addresses with commas. Everyone on it can see the others.</p>
                  </div>
                  <div className="field">
                    <label htmlFor={`${e.id}-subject`}>Subject</label>
                    <input id={`${e.id}-subject`} name="subject" defaultValue={e.subject} maxLength={150} autoComplete="off" />
                  </div>
                  <div className="field">
                    <label htmlFor={`${e.id}-body`}>Message</label>
                    <textarea id={`${e.id}-body`} name="body" rows={12} defaultValue={e.body} />
                  </div>
                  <div className="form-actions">
                    <button type="submit" name="op" value="send" className="button gold">
                      Send
                    </button>
                    <button type="submit" name="op" value="save" className="button secondary">
                      Save for later
                    </button>
                  </div>
                </SaveForm>
                <form action={setAsideAction} className="remove-form">
                  <input type="hidden" name="id" value={e.id} />
                  <ConfirmButton className="link-button danger" message="Set this email aside? It won't go out.">
                    Don&rsquo;t send this one
                  </ConfirmButton>
                </form>
              </details>
            </li>
          ))}
        </ul>
      )}

      <section className="ov-card" aria-labelledby="auto-heading">
        <h2 id="auto-heading">What gets written, and when</h2>
        <ul className="record-list compact">
          {(Object.keys(EMAIL_KINDS) as EmailKind[]).map((kind) => {
            const on = sendsItself(records.options, kind);
            return (
              <li key={kind}>
                <div className="record">
                  <span className="person">
                    <strong>{EMAIL_KINDS[kind]}</strong>
                    <span className="muted small">{WHEN[kind]}</span>
                  </span>
                  <span className="record-meta">{on ? "Goes out on its own" : "Waits for you"}</span>
                  <form action={autoSendAction}>
                    <input type="hidden" name="kind" value={kind} />
                    <input type="hidden" name="on" value={on ? "" : "yes"} />
                    {on ? (
                      <button type="submit" className="link-button">
                        Make {EMAIL_KINDS[kind].toLowerCase()} wait for me
                      </button>
                    ) : (
                      <ConfirmButton className="link-button" message={`Send ${EMAIL_KINDS[kind].toLowerCase()} emails without asking you first?`}>
                        Send {EMAIL_KINDS[kind].toLowerCase()} without asking
                      </ConfirmButton>
                    )}
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {done.length > 0 && (
        <>
          <h2 className="list-title">Sent and set aside</h2>
          <ul className="record-list compact">
            {done.map((e) => (
              <li key={e.ref}>
                <div className="record">
                  <span className="person">
                    <strong>{e.subject}</strong>
                    <span className="muted small">
                      {placeName(e.location)}, to {e.to}
                    </span>
                    {e.status === "Sending" && <span className="warn small">Not sure this one went out. {e.problem}</span>}
                    {e.status === "Sent" && e.problem && <span className="muted small">{e.problem}</span>}
                  </span>
                  <span className="record-meta">{e.status === "Sent" ? `Sent ${formatPlanDate(e.sentOn)}` : e.status === "Sending" ? "Unsure" : "Set aside"}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
