// The ONLY file that talks to LLM providers (same rule as Project 1).

import OpenAI from "openai";
import { env } from "../config/env.js";
import { readRateHeaders } from "./rateGate.js";

/**
 * Creates a completeJson() function bound to one provider + model.
 *
 * The openai package retries network errors, 429 (rate limit) and 5xx errors by
 * itself, waiting as long as the provider's "retry-after" hint says. Groq's free tier
 * allows 8000 tokens per minute and 100 requests per DAY (read from its x-ratelimit-*
 * headers in Milestone 8), so a handful of emails in a row can hit 429: we allow 5
 * retries instead of the default 2. Bulk mode avoids most 429s with rateGate.js.
 * Our OWN retry in triage.service.js handles a different problem: answers that arrive but are WRONG.
 */
export function createCompleteJson({ baseURL, apiKey, model }) {
  const client = new OpenAI({ baseURL, apiKey, maxRetries: 5 });

  /**
   * Asks the model for JSON that follows a JSON Schema ("structured outputs").
   * Returns the raw text plus details. It does NOT validate: that is the caller's job.
   *
   * @param {{ role: string, content: string }[]} messages  system + user (+ earlier attempts on a retry)
   */
  return async function completeJson({ messages, schemaName, jsonSchema }) {
    // .withResponse() also gives us the HTTP response, for the rate-limit headers.
    const { data: response, response: http } = await client.chat.completions
      .create({
        model,
        temperature: 0, // triage should be repeatable, not creative
        // Generous limit: some models "think" with hidden tokens that count toward it.
        max_tokens: 2000,
        messages,
        response_format: {
          type: "json_schema",
          json_schema: { name: schemaName, schema: jsonSchema, strict: true },
        },
      })
      .withResponse();

    const choice = response.choices[0];
    return {
      text: choice.message.content ?? "",
      finishReason: choice.finish_reason, // "length" = cut off, JSON will be broken
      usage: response.usage,
      model: response.model,
      rateLimit: readRateHeaders(http.headers), // null for Ollama (no limits)
    };
  };
}

// The default model from .env (Groq or Ollama): used by the API and the sample scripts.
export const completeJson = createCompleteJson({
  baseURL: env.LLM_BASE_URL,
  apiKey: env.LLM_API_KEY,
  model: env.LLM_MODEL,
});

// The LOCAL model: the only one allowed to see your real emails (Gmail import).
// Ollama ignores the API key, but the openai package needs some value.
export const completeJsonLocal = createCompleteJson({
  baseURL: env.LOCAL_LLM_BASE_URL,
  apiKey: "ollama",
  model: env.LOCAL_LLM_MODEL,
});

/**
 * True when the provider itself rejected the model's answer for breaking the schema
 * (Groq: HTTP 400, code "json_validate_failed", with the bad text in failed_generation).
 * That's worth a retry. A 400 for any other reason (bad model name...) is not.
 */
export function isSchemaRejection(err) {
  return err?.status === 400 && (err.error?.code === "json_validate_failed" || err.error?.failed_generation != null);
}
