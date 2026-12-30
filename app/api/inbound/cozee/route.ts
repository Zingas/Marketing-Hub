import { config } from "@/lib/config";
import { cozeeMessage, fromCozee } from "@/lib/inbound";

export const maxDuration = 60;

/** Cozee posts each message in the questions channel here (README → Questions by email and Cozee). */
export async function POST(request: Request) {
  const body = await request.text();
  // Cozee's first test comes before it gives out the secret. It's let through, and nothing else is.
  if (!config.cozeeSecret) return new Response(null, { status: body.length < 10_000 && body.includes('"webhook.test"') ? 204 : 503 });
  if (!fromCozee(request.headers, body)) return new Response("Unauthorized", { status: 401 });
  const event = await Promise.resolve(body).then(JSON.parse).catch(() => null);
  if (!event || typeof event !== "object") return new Response("Send JSON", { status: 400 });
  return Response.json({ outcome: await cozeeMessage(event) });
}
