import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isDemo } from "./config";

// Small signed notes the hub hands to a browser and trusts when they come back. The purpose is
// part of the signature, so a note made for one thing can't be used for another.

function secret() {
  const value = process.env.AUTH_SECRET || (isDemo ? "demo-only-secret" : "");
  if (!value) throw new Error("AUTH_SECRET is not set.");
  return value;
}

const signature = (purpose: string, payload: string) => createHmac("sha256", secret()).update(`${purpose}\n${payload}`).digest("base64url");

export function signNote(purpose: string, data: Record<string, unknown>, ttlMs: number): string {
  const payload = Buffer.from(JSON.stringify({ ...data, x: Date.now() + ttlMs })).toString("base64url");
  return `${payload}.${signature(purpose, payload)}`;
}

/** What was signed, or null if the note was changed, expired or made for something else. */
export function readNote(purpose: string, note: string): Record<string, unknown> | null {
  const [payload, given] = note.split(".");
  if (!payload || !given) return null;
  const a = Buffer.from(signature(purpose, payload));
  const b = Buffer.from(given);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Record<string, unknown>;
    return typeof data.x === "number" && data.x > Date.now() ? data : null;
  } catch {
    return null;
  }
}
