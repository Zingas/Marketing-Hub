"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { askAction } from "@/app/(hub)/ask/actions";
import type { AskResult } from "@/lib/ask";

interface Turn {
  id: number;
  question: string;
  result: AskResult | { error: string } | null;
}

/** Files open in a new tab; pages of the hub open in place. */
function SourceLink({ href, children }: { href: string; children: React.ReactNode }) {
  return href.startsWith("/api/") ? (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  ) : (
    <Link href={href}>{children}</Link>
  );
}

export function AskBox({ location, examples, ai }: { location: string; examples: string[]; ai: boolean }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [pending, start] = useTransition();
  const next = useRef(1);

  const ask = (raw: string) => {
    const text = raw.trim();
    if (!text || pending) return;
    const id = next.current++;
    setTurns((t) => [{ id, question: text, result: null }, ...t]);
    setQuestion("");
    start(async () => {
      const result = await askAction(text, location).catch(() => ({ error: "That didn't go through. Check your connection and try again." }));
      setTurns((t) => t.map((x) => (x.id === id ? { ...x, result } : x)));
    });
  };

  return (
    <>
      <form
        className="hero-search ask-form"
        onSubmit={(e) => {
          e.preventDefault();
          ask(question);
        }}
      >
        <label htmlFor="ask-q" className="visually-hidden">
          Your question
        </label>
        <input id="ask-q" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={500} placeholder="When are our screens due from the printer?" autoComplete="off" />
        <button type="submit" disabled={pending}>
          {pending ? "Looking" : "Ask"}
        </button>
      </form>
      {turns.length === 0 && (
        <p className="ask-examples">
          {examples.map((e) => (
            <button key={e} type="button" className="filter" onClick={() => ask(e)}>
              {e}
            </button>
          ))}
        </p>
      )}
      <div aria-live="polite">
        {turns.map((t) => (
          <section key={t.id} className="ask-turn">
            <h2>{t.question}</h2>
            {!t.result ? (
              <p className="muted">{ai ? "Reading the plan, scripts and guides…" : "Looking…"}</p>
            ) : "error" in t.result ? (
              <p className="form-error">{t.result.error}</p>
            ) : "answer" in t.result ? (
              <>
                <p className="ask-answer">
                  {t.result.answer.parts.map((p, i) => (
                    <span key={i}>
                      {p.text}
                      {p.from.map((n) => (
                        <sup key={n}>
                          <a href={`#source-${t.id}-${n}`} aria-label={`Source ${n}`}>
                            {n}
                          </a>
                        </sup>
                      ))}
                    </span>
                  ))}
                </p>
                {t.result.answer.sources.length > 0 ? (
                  <ol className="ask-sources">
                    {t.result.answer.sources.map((s, i) => (
                      <li key={s.href} id={`source-${t.id}-${i + 1}`}>
                        <SourceLink href={s.href}>{s.title}</SourceLink>
                        <span className="muted small">{s.quote}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="muted small">No source in the hub backs this up, so check with HQ before you rely on it.</p>
                )}
              </>
            ) : t.result.found.length ? (
              <ul className="ask-sources">
                {t.result.found.map((f, i) => (
                  <li key={i}>
                    <SourceLink href={f.href}>{f.title}</SourceLink>
                    <span className="record-text">{f.passage}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">
                Nothing in the hub matches that. Try other words, or <Link href="/requests">ask HQ</Link>.
              </p>
            )}
          </section>
        ))}
      </div>
    </>
  );
}
