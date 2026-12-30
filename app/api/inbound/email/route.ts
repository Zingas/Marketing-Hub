import { config } from "@/lib/config";
import { emailArrived, sameSecret } from "@/lib/inbound";

export const maxDuration = 60;

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Zapier posts each email sent to the marketing address here (README → Questions by email and Cozee). */
export async function POST(request: Request) {
  if (!config.inboundSecret || !sameSecret(request.headers.get("authorization") ?? "", `Bearer ${config.inboundSecret}`)) return new Response("Unauthorized", { status: 401 });
  const mail = await request.json().catch(() => null);
  if (!mail || typeof mail !== "object") return new Response("Send JSON", { status: 400 });
  const files = Array.isArray(mail.files) ? mail.files.map(str) : str(mail.files).split("\n");
  const outcome = await emailArrived({ id: str(mail.id), thread: str(mail.thread), from: str(mail.from), fromName: str(mail.fromName), subject: str(mail.subject), text: str(mail.text), files });
  return Response.json({ outcome });
}
