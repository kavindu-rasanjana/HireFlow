import "server-only";

import Anthropic from "@anthropic-ai/sdk";

/** Model used for every Ask HireFlow AI feature. */
export const AI_MODEL = "claude-opus-5-5";

/**
 * Server-side refusal fallback: if the model declines a request, the API
 * re-runs it on a suitable fallback model inside the same call.
 */
export const AI_BETAS = ["server-side-fallback-2026-07-01"];

export function isAiConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

/** Reads ANTHROPIC_API_KEY from the environment. Create per request. */
export function createAiClient(): Anthropic {
  return new Anthropic();
}

export class AiUnavailableError extends Error {}

/** A friendly message for any Claude API failure (shown in the chat). */
export function describeAiError(error: unknown): string {
  if (error instanceof AiUnavailableError) return error.message;
  if (error instanceof Anthropic.RateLimitError) {
    return "AI eka danata busy. Tikakin aye try karanna.";
  }
  if (error instanceof Anthropic.AuthenticationError) {
    return "AI key eka weda karanne na. Server eke ANTHROPIC_API_KEY eka check karanna.";
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return "AI service ekata connect wenna bari una. Aye try karanna.";
  }
  if (error instanceof Anthropic.APIError) {
    return `AI error (${error.status ?? "unknown"}). Aye try karanna.`;
  }
  return "AI eke prashnayak awa. Aye try karanna.";
}
