// The ONLY file that talks to the LLM provider (same rule as Project 1).

import OpenAI from "openai";
import { env } from "../config/env.js";

const client = new OpenAI({ baseURL: env.LLM_BASE_URL, apiKey: env.LLM_API_KEY });

/**
 * Asks the model for JSON that follows a JSON Schema ("structured outputs").
 * Returns the raw text plus details. It does NOT validate: that is the caller's job.
 */
export async function completeJson({ systemPrompt, userMessage, schemaName, jsonSchema, model = env.LLM_MODEL }) {
  const response = await client.chat.completions.create({
    model,
    temperature: 0, // triage should be repeatable, not creative
    // Generous limit: some models "think" with hidden tokens that count toward it.
    max_tokens: 2000,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: schemaName, schema: jsonSchema, strict: true },
    },
  });

  const choice = response.choices[0];
  return {
    text: choice.message.content ?? "",
    finishReason: choice.finish_reason, // "length" = cut off, JSON will be broken
    usage: response.usage,
    model: response.model,
  };
}
