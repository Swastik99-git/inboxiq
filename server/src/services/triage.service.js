// Triage one email: prompt → LLM with JSON schema → parse → Zod validate,
// and RETRY when the answer is broken, telling the model what was wrong.
//
//   attempt 1 ──▶ ok? ──yes──▶ return { ok: true, data }
//                  │no (cut off / not JSON / failed Zod / provider rejected it)
//                  ▼
//   attempt 2 = same messages + the bad answer + "this was wrong because ..."
//                  ...up to maxAttempts, then return { ok: false, error, attempts }

import { getPrompt } from "../prompts/index.js";
import { TriageSchema, triageJsonSchema, describeIssues } from "../schemas/triage.schema.js";
import { completeJson, isSchemaRejection } from "./llm.service.js";

/**
 * Checks ONE raw answer. Pure function (no network), so it is easy to test.
 * @returns {{ ok: true, data: object } | { ok: false, error: string }}
 */
export function checkAnswer({ text, finishReason }) {
  if (finishReason === "length") {
    return { ok: false, error: "The answer was cut off before the end (max_tokens reached)." };
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "The answer was not valid JSON." };
  }
  const result = TriageSchema.safeParse(data);
  if (!result.success) {
    return { ok: false, error: `The JSON broke these rules: ${describeIssues(result.error)}` };
  }
  return { ok: true, data: result.data };
}

/**
 * @param {{ from: string, subject: string, body: string }} email
 * @param {object} [options]
 * @param {object} [options.prompt]       a prompt module (version, systemPrompt, buildUserMessage)
 * @param {number} [options.maxAttempts]  total tries, including the first one
 * @param {Function} [options.complete]   the LLM call; tests pass a fake one here
 */
export async function triageEmail(email, { prompt = getPrompt(), maxAttempts = 3, complete = completeJson } = {}) {
  const started = Date.now();
  const messages = [
    { role: "system", content: prompt.systemPrompt },
    // Few-shot examples (prompt v3+): earlier "turns" showing a solved email and its JSON.
    ...(prompt.examples ?? []).flatMap((ex) => [
      { role: "user", content: prompt.buildUserMessage(ex.email) },
      { role: "assistant", content: JSON.stringify(ex.result) },
    ]),
    { role: "user", content: prompt.buildUserMessage(email) },
  ];
  const attempts = []; // what went wrong on each failed try, for logs and debugging
  let model = null;
  const usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }; // summed over all tries

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    let answerText;
    let check;

    try {
      const raw = await complete({ messages, schemaName: "triage_result", jsonSchema: triageJsonSchema });
      model = raw.model;
      for (const k of Object.keys(usage)) usage[k] += raw.usage?.[k] ?? 0;
      answerText = raw.text;
      check = checkAnswer(raw);
    } catch (err) {
      // Only "the provider rejected a broken answer" is retried here.
      // Wrong API key, Ollama not running, unknown model... are thrown to the caller.
      if (!isSchemaRejection(err)) throw err;
      answerText = String(err.error?.failed_generation ?? "");
      check = { ok: false, error: "The answer did not match the JSON schema, so the provider rejected it." };
    }

    const meta = () => ({ promptVersion: prompt.version, model, usage, ms: Date.now() - started, attempts: attempt });

    if (check.ok) {
      return { ok: true, data: check.data, failedAttempts: attempts, meta: meta() };
    }

    attempts.push({ attempt, error: check.error, raw: answerText.slice(0, 500) });
    if (attempt === maxAttempts) {
      return { ok: false, error: check.error, raw: answerText, failedAttempts: attempts, meta: meta() };
    }

    // Feedback for the next try: show the model its own answer and what was wrong.
    // (Like a teacher returning homework with the mistakes circled.)
    if (answerText) messages.push({ role: "assistant", content: answerText });
    messages.push({
      role: "user",
      content: `Your previous answer was invalid. Problem: ${check.error}\nReturn the corrected triage result for the same email, as JSON that follows the schema and all the rules.`,
    });
  }
}
