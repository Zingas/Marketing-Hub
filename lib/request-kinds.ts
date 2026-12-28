import { formatPlanDate, nextWeekday, today } from "./dates";

export const REQUEST_KINDS = ["Question", "Vehicle wrap", "Yard or job sign", "Local ad", "Design", "Print order", "Something else"] as const;
export const REQUEST_STATUSES = ["New", "In progress", "Waiting on you", "Done", "Declined"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
export const isClosed = (status: string) => status === "Done" || status === "Declined";

/** `waitingSince` is when the location last wrote without an answer. It's cleared when HQ answers. */
interface Waiting {
  status: string;
  waitingSince: string;
}

/** Whether the location is waiting to hear back. */
export const needsReply = (r: Waiting) => !isClosed(r.status) && (r.status === "New" || Boolean(r.waitingSince));

/** The day HQ should answer by: one business day after the location wrote, or "" if nobody's waiting. */
export function replyBy(r: Waiting): string {
  return needsReply(r) && r.waitingSince ? nextWeekday(today(new Date(r.waitingSince))) : "";
}

export const replyLate = (r: Waiting, now = today()) => Boolean(replyBy(r)) && replyBy(r) < now;

/** "Dec 28, 1:27 PM" in Eastern time. */
export function formatMoment(iso: string): string {
  if (!iso) return "";
  const at = new Date(iso);
  return `${formatPlanDate(today(at), "short")}, ${at.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" })}`;
}
