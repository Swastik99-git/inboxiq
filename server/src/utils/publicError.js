// Turns any error into { status, body } that is SAFE to show a user.
// Details for developers go to the server log; users get a clear, short message.
// Used by the error handler (normal JSON responses) AND by streaming routes,
// which can't use a status code once the stream has started.

import { ZodError } from "zod";
import OpenAI from "openai";

export function toPublicError(err) {
  // Bad input from the client
  if (err instanceof ZodError) {
    return {
      status: 400,
      body: {
        error: "Invalid request",
        details: err.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
      },
    };
  }

  // Body wasn't valid JSON (thrown by express.json())
  if (err.type === "entity.parse.failed") {
    return { status: 400, body: { error: "Request body must be valid JSON" } };
  }

  // Errors we throw on purpose, e.g. new HttpError(404, "Conversation not found")
  if (err.expose && err.status) {
    return { status: err.status, body: { error: err.message } };
  }

  // Could not reach the AI server. Checked BEFORE APIError (it's a kind of APIError).
  if (err instanceof OpenAI.APIConnectionError) {
    console.error("[LLM] connection failed:", err.message);
    return { status: 503, body: { error: "AI service is unreachable. Is Ollama running?" } };
  }

  // Free-tier rate limit hit
  if (err instanceof OpenAI.RateLimitError) {
    console.error("[LLM] rate limited:", err.message);
    return { status: 429, body: { error: "Too many AI requests right now. Please wait a moment." } };
  }

  // Any other error from the AI provider (wrong model name, bad key...)
  if (err instanceof OpenAI.APIError) {
    console.error(`[LLM] provider error ${err.status}:`, err.message);
    return { status: 502, body: { error: "The AI service returned an error." } };
  }

  // Anything else is a bug in our code
  console.error("[SERVER] unexpected error:", err);
  return { status: 500, body: { error: "Something went wrong on our side." } };
}

// A small error class for "expected" errors we want to show the user.
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}
