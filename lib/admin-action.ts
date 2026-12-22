import "server-only";
import { redirect } from "next/navigation";
import { SheetWriteError } from "./sheet-write";

// Shared by HQ's server actions: make a change, then reload a page with a short note.

export type SaveResult = { error: string } | void;

export const field = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export function back(href: string, kind: "notice" | "error", message: string): never {
  const url = new URL(href, "http://hub.local");
  url.searchParams.delete("notice");
  url.searchParams.delete("error");
  url.searchParams.set(kind, message.slice(0, 300));
  redirect(`${url.pathname}${url.search}${url.hash}`);
}

export function friendlyError(error: unknown): string {
  if (error instanceof SheetWriteError) return error.message;
  console.error("Admin change failed:", error);
  return "Google didn't save that change. Try again in a minute.";
}

/** Runs a change and turns the outcome into a note on the page. */
export async function attempt(href: string, change: () => Promise<string>): Promise<never> {
  let message: string;
  try {
    message = await change();
  } catch (error) {
    back(href, "error", friendlyError(error));
  }
  back(href, "notice", message);
}

/**
 * For forms where people type something. On a problem it returns the message instead of
 * reloading, so nothing they typed is lost (see components/SaveForm.tsx).
 */
export async function save(href: string, change: () => Promise<string>): Promise<SaveResult> {
  let message: string;
  try {
    message = await change();
  } catch (error) {
    return { error: friendlyError(error) };
  }
  back(href, "notice", message);
}
