import "server-only";
import { parseDate } from "./dates";
import { formatCents, parseCents, storeCents } from "./money";
import { SheetWriteError } from "./sheet-write";

// Reads what people type into forms, with one plain sentence when something's wrong.

export const line = (form: FormData, key: string, max = 200) =>
  String(form.get(key) ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

export const text = (form: FormData, key: string, max = 4000) =>
  String(form.get(key) ?? "")
    .replace(/\r\n?/g, "\n")
    .trim()
    .slice(0, max);

export function needed(form: FormData, key: string, message: string, max = 200): string {
  const value = line(form, key, max);
  if (!value) throw new SheetWriteError(message);
  return value;
}

export function pick<T extends string>(form: FormData, key: string, choices: readonly T[], fallback: T): T {
  const value = String(form.get(key) ?? "");
  return choices.find((c) => c === value) ?? fallback;
}

/** "YYYY-MM-DD", or "" when left blank. */
export function date(form: FormData, key: string, label = "That date"): string {
  const raw = line(form, key, 40);
  if (!raw) return "";
  const parsed = parseDate(raw);
  if (!parsed) throw new SheetWriteError(`${label} doesn't look like a date.`);
  return parsed;
}

/** An amount as it's stored, or "" when left blank. */
export function money(form: FormData, key: string, label: string): string {
  const raw = line(form, key, 40);
  if (!raw) return "";
  const cents = parseCents(raw);
  if (cents === null) throw new SheetWriteError(`${label} should be a dollar amount, like ${formatCents(120000)}.`);
  return storeCents(cents);
}

/** A whole number as it's stored, or "" when left blank. */
export function whole(form: FormData, key: string, label: string, max = 1_000_000): string {
  const raw = line(form, key, 20).replace(/,/g, "");
  if (!raw) return "";
  if (!/^\d+$/.test(raw) || Number(raw) > max) throw new SheetWriteError(`${label} should be a whole number.`);
  return String(Number(raw));
}

export function email(form: FormData, key: string): string {
  const value = line(form, key, 200).toLowerCase();
  if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new SheetWriteError("That email address doesn't look right.");
  return value;
}

/** A web link, or "" when left blank. Adds https:// when someone leaves it off. */
export function link(form: FormData, key: string): string {
  const raw = line(form, key, 500);
  if (!raw) return "";
  const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  if (!/^https?:\/\/[^\s/.]+\.[^\s]+$/i.test(url)) throw new SheetWriteError("That link doesn't look right. It should look like https://example.com.");
  return url;
}
