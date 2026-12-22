"use client";

import { useEffect, useRef, useState, useTransition } from "react";

type Action = (form: FormData) => Promise<{ error: string } | void>;

interface Props {
  action: Action;
  className?: string;
  /** Ask before leaving the page with unsaved changes. */
  guard?: boolean;
  onEdit?: (form: HTMLFormElement) => void;
  children: React.ReactNode;
}

/** A form that keeps what was typed when saving fails, and shows the problem next to the buttons. */
export function SaveForm({ action, className, guard, onEdit, children }: Props) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [dirty, setDirty] = useState(false);
  const alert = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!guard || !dirty || pending) return;
    const message = "You have changes that aren't saved. Leave without saving them?";
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    // Links inside the hub don't reload the page, so they need their own check.
    const click = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.("a[href]");
      if (link && link.getAttribute("target") !== "_blank" && !e.metaKey && !e.ctrlKey && !window.confirm(message)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", click, true);
    };
  }, [guard, dirty, pending]);

  useEffect(() => {
    if (error) alert.current?.scrollIntoView({ block: "center" });
  }, [error]);

  return (
    <form
      // Used only if someone submits before the page finishes loading.
      action={action as (form: FormData) => Promise<void>}
      className={className}
      aria-busy={pending}
      onInput={(e) => {
        setDirty(true);
        onEdit?.(e.currentTarget);
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        setError(null);
        start(async () => {
          const result = await action(data);
          if (result?.error) setError(result.error);
        });
      }}
    >
      {children}
      {pending && (
        <p className="muted small" role="status">
          Saving…
        </p>
      )}
      {error && (
        <p className="form-error" role="alert" ref={alert}>
          {error}
        </p>
      )}
    </form>
  );
}
