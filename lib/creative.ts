import { isClosed } from "./request-kinds";
import type { Rec } from "./tables";

// Creative a location asks for on one of its local options. Each ask is an ordinary request
// (lib/requests.ts) that remembers which option it's for.

/** What can be asked for, and the kind of request each one is. */
export const PIECES = {
  "Magazine or print ad": "Local ad",
  "Banner or sign": "Design",
  "Flyer or door hanger": "Print order",
  "Postcard or mailer": "Print order",
  "Logo for a sponsor list or program": "Design",
  "Booth or event materials": "Design",
  "Social or digital graphic": "Design",
  "Something else": "Something else",
} as const;
export type Piece = keyof typeof PIECES;
export const PIECE_NAMES = Object.keys(PIECES) as Piece[];

/** The request's title and details, so whoever makes it has the whole brief in one place. */
export function creativeBrief(option: Pick<Rec<"fund">, "name" | "contact">, ask: { piece: Piece; size: string; quantity: string; words: string }) {
  return {
    kind: PIECES[ask.piece],
    title: `${ask.piece}: ${option.name}`.slice(0, 120),
    details: [`For ${option.name}, on the go-to-market plan.`, ask.size && `Size or specs: ${ask.size}`, ask.quantity && `How many to print: ${ask.quantity}`, option.contact && `Contact there: ${option.contact}`, ask.words && `What it should say:\n${ask.words}`].filter(Boolean).join("\n"),
  };
}

type Ask = Pick<Rec<"requests">, "fund" | "status" | "neededBy">;

export const asksFor = <R extends Pick<Ask, "fund">>(requests: R[], option: string): R[] => requests.filter((r) => r.fund === option);

/** One line on where an option's creative stands. */
export function creativeStatus(asks: Ask[]): string {
  const wanted = asks.filter((a) => a.status !== "Declined");
  if (!wanted.length) return "None asked for";
  const open = wanted.filter((a) => !isClosed(a.status));
  return open.length ? `${open.length} of ${wanted.length} still to make` : "Done";
}
