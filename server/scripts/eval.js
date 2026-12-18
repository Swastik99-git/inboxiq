// Milestone 5: score a prompt version against the 20 labelled made-up emails.
//
// Run:  npm run eval                          prompt v1, model from .env (Groq)
//       npm run eval -- --local               prompt v1, local Ollama (the model your real emails use)
//       npm run eval -- --prompt v2           another prompt version (Milestone 6)
//       npm run eval -- --only e05            one email
//
// Prints every mistake and a score card, and saves a report in evals/results/
// so prompt versions can be compared later ("is v2 really better than v1?").

import { parseArgs } from "node:util";
import { mkdirSync, writeFileSync } from "node:fs";
import { env } from "../src/config/env.js";
import { getPrompt } from "../src/prompts/index.js";
import { triageEmail } from "../src/services/triage.service.js";
import { completeJson, completeJsonLocal } from "../src/services/llm.service.js";
import { dataset } from "../evals/dataset.js";
import { scoreOne, summarize } from "../evals/score.js";

const { values: args } = parseArgs({
  options: {
    prompt: { type: "string", default: "v1" },
    local: { type: "boolean", default: false },
    only: { type: "string" },
  },
});

const prompt = getPrompt(args.prompt);
const complete = args.local ? completeJsonLocal : completeJson;
const modelName = args.local ? env.LOCAL_LLM_MODEL : env.LLM_MODEL;
const items = args.only ? dataset.filter((d) => d.id === args.only) : dataset;
if (items.length === 0) {
  console.error(`No eval email with id "${args.only}".`);
  process.exit(1);
}

console.log(`🧪 Eval: prompt ${prompt.version}, model ${modelName}, ${items.length} emails\n`);

const rows = [];
let tokens = 0;
let ms = 0;
let attempts = 0;

// One at a time: free tiers have rate limits, and the local model can only do one at a time anyway.
for (const item of items) {
  let predicted = null;
  let error = null;
  try {
    const outcome = await triageEmail(item.email, { prompt, complete });
    tokens += outcome.meta.usage.total_tokens;
    ms += outcome.meta.ms;
    attempts += outcome.meta.attempts;
    if (outcome.ok) predicted = outcome.data;
    else error = outcome.error;
  } catch (err) {
    error = err.message; // e.g. Ollama not running: counted as a failure, the eval goes on
  }

  const mark = scoreOne(item.expected, predicted);
  rows.push({ id: item.id, note: item.note, expected: item.expected, predicted, error, mark });

  const got = predicted ? `${predicted.category} / ${predicted.priority} / reply:${predicted.needsReply}` : `FAILED (${error})`;
  const want = `${item.expected.category} / ${item.expected.priority} / reply:${item.expected.needsReply}`;
  const icon = mark.allCorrect ? "✅" : mark.missedImportant ? "🚨" : "❌";
  console.log(`${icon} ${item.id} ${item.note}`);
  if (!mark.allCorrect) console.log(`     expected ${want}\n     got      ${got}`);
}

const summary = summarize(rows);
const line = (label, s) => `${label.padEnd(26)} ${String(s.correct).padStart(2)}/${summary.total}  (${s.pct}%)`;
console.log(`\n📊 Score card: prompt ${prompt.version}, ${modelName}`);
console.log(line("category", summary.category));
console.log(line("priority (exact)", summary.priority));
console.log(line("priority (within 1 level)", summary.priorityClose));
console.log(line("needsReply", summary.needsReply));
console.log(line("all three correct", summary.allCorrect));
console.log(`🚨 important emails buried  ${summary.missedImportant.count}/${summary.missedImportant.outOf}  (urgent/high shown as medium/low)`);
console.log(`failed (no valid JSON)     ${summary.failed}/${summary.total}`);
console.log(`avg time ${Math.round(ms / items.length / 100) / 10} s, avg attempts ${(attempts / items.length).toFixed(2)}, total tokens ${tokens}`);

// Save the report only for full runs, so reports are always comparable.
if (!args.only) {
  mkdirSync("evals/results", { recursive: true });
  const date = new Date().toISOString().slice(0, 10);
  const file = `evals/results/${date}_${prompt.version}_${modelName.replace(/[^a-z0-9.-]+/gi, "-")}.json`;
  const report = {
    date: new Date().toISOString(),
    promptVersion: prompt.version,
    model: modelName,
    summary,
    avgMs: Math.round(ms / items.length),
    avgAttempts: attempts / items.length,
    totalTokens: tokens,
    rows: rows.map(({ id, expected, predicted, error, mark }) => ({
      id,
      expected,
      predicted: predicted && { category: predicted.category, priority: predicted.priority, needsReply: predicted.needsReply },
      error,
      mark,
    })),
  };
  writeFileSync(file, JSON.stringify(report, null, 2) + "\n");
  console.log(`\n💾 Report saved: ${file}`);
}
