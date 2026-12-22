import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { config } from "./config";

// Talking to Claude, for Ask the hub and the library suggestions. Both need a key and a model
// name, set in Vercel (README → AI).

export function aiReady() {
  return Boolean(config.aiKey && config.aiModel);
}

/** A problem worth showing as it is. */
export class AiError extends Error {}

type Ask = Pick<Anthropic.Beta.MessageCreateParamsNonStreaming, "messages" | "system" | "output_config"> & { max_tokens?: number };

/** One question, one answer. If the model declines, the API tries another one before giving up. */
export async function askClaude(input: Ask): Promise<Anthropic.Beta.BetaMessage> {
  if (!aiReady()) throw new AiError("This needs an AI key before it can run.");
  const client = new Anthropic({ apiKey: config.aiKey, maxRetries: 2, timeout: 110_000 });
  let message: Anthropic.Beta.BetaMessage;
  try {
    message = await client.beta.messages.create({
      ...input,
      model: config.aiModel,
      max_tokens: input.max_tokens ?? 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
  } catch (error) {
    console.error("AI request failed:", error instanceof Anthropic.APIError ? `${error.status} ${error.message}` : error);
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) throw new AiError("The AI key isn't working. HQ can check it in Vercel.");
    if (error instanceof Anthropic.RateLimitError) throw new AiError("Too many questions at once. Try again in a minute.");
    throw new AiError("That didn't go through. Try again in a minute.");
  }
  if (message.stop_reason === "refusal") throw new AiError("That one can't be answered here. Ask HQ instead.");
  if (message.stop_reason !== "end_turn") throw new AiError("The answer didn't come back complete. Try again.");
  return message;
}
