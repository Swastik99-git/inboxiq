// Triage one email: prompt → LLM with JSON schema → parse → validate.
// Milestone 1: one attempt; a bad answer is reported, not hidden.
// Milestone 2 adds a retry that tells the model what was wrong.

import * as promptV1 from "../prompts/triage.v1.js";
import { TriageSchema, triageJsonSchema } from "../schemas/triage.schema.js";
import { completeJson } from "./llm.service.js";

export async function triageEmail(email, { prompt = promptV1 } = {}) {
  const started = Date.now();
  const raw = await completeJson({
    systemPrompt: prompt.systemPrompt,
    userMessage: prompt.buildUserMessage(email),
    schemaName: "triage_result",
    jsonSchema: triageJsonSchema,
  });
  const ms = Date.now() - started;
  const meta = { promptVersion: prompt.version, model: raw.model, usage: raw.usage, ms };

  if (raw.finishReason === "length") {
    return { ok: false, error: "The answer was cut off (max_tokens reached).", raw: raw.text, meta };
  }

  let data;
  try {
    data = JSON.parse(raw.text);
  } catch {
    return { ok: false, error: "The model did not return valid JSON.", raw: raw.text, meta };
  }

  // Never trust model output: check it, even though we sent a schema.
  const result = TriageSchema.safeParse(data);
  if (!result.success) {
    const problems = result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`);
    return { ok: false, error: `Schema check failed: ${problems.join("; ")}`, raw: raw.text, meta };
  }

  return { ok: true, data: result.data, meta };
}
