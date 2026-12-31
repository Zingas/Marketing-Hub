"use server";

import { AiError } from "@/lib/ai";
import { askHub, type AskResult } from "@/lib/ask";
import { today } from "@/lib/dates";
import { getLibrary } from "@/lib/library";
import { openPlace } from "@/lib/place";
import { getRecords } from "@/lib/records";

const HOUR = 60 * 60 * 1000;
const PER_HOUR = 30;
const asked = new Map<string, number[]>();

/** Keeps one person, or a stuck page, from running up the AI bill. */
function tooMany(email: string): boolean {
  const recent = (asked.get(email) ?? []).filter((t) => Date.now() - t < HOUR);
  if (recent.length >= PER_HOUR) return true;
  asked.set(email, [...recent, Date.now()]);
  return false;
}

export async function askAction(question: string, location: string): Promise<AskResult | { error: string }> {
  const asking = String(question).replace(/\s+/g, " ").trim().slice(0, 500);
  const { viewer, settings, place, canSwitch } = await openPlace("hub", String(location));
  if (!asking) return { error: "Type a question first." };
  if (tooMany((viewer.viewedBy ?? viewer).email)) return { error: `That's ${PER_HOUR} questions in an hour. Give it a little while, or ask HQ on the Questions and requests page.` };
  try {
    const [records, library] = await Promise.all([getRecords(), getLibrary()]);
    return await askHub({ viewer, settings, records, library, place: canSwitch && !location ? null : place, today: today() }, asking);
  } catch (error) {
    if (error instanceof AiError) return { error: error.message };
    console.error("Ask the hub failed:", error);
    return { error: "The hub couldn't read everything it needs right now. Try again in a minute." };
  }
}
