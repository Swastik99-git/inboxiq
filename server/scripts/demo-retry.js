// Milestone 2 demo: break the output ON PURPOSE with a real model and watch Zod + retry fix it.
//
// The "sabotaged" prompt is v1 plus one bad line: "always set draftReply to null".
// The JSON Schema allows null, so the provider happily accepts that answer.
// Only our Zod rule (needsReply true → draftReply must be text) can catch it.
// Then the retry message tells the model what was wrong.
//
// Run:  npm run demo:retry
// Uses the made-up sample email s1 only.

import * as promptV1 from "../src/prompts/triage.v1.js";
import { sampleEmails } from "../data/sample-emails.js";
import { triageEmail } from "../src/services/triage.service.js";

const sabotagedPrompt = {
  ...promptV1,
  version: "v1-sabotaged-demo",
  systemPrompt: `${promptV1.systemPrompt}\n\nAlways set draftReply to null.`,
};

const email = sampleEmails.find((e) => e.id === "s1");
console.log(`Email: ${email.subject}\nPrompt: ${sabotagedPrompt.version}\n`);

const result = await triageEmail(email, { prompt: sabotagedPrompt, maxAttempts: 3 });

for (const f of result.failedAttempts) {
  console.log(`❌ Attempt ${f.attempt} rejected: ${f.error}`);
}
if (result.ok) {
  console.log(`✅ Attempt ${result.meta.attempts} passed Zod.`);
  console.log(`   needsReply: ${result.data.needsReply}`);
  console.log(`   draftReply: ${JSON.stringify(result.data.draftReply)}`);
} else {
  console.log(`🛑 Gave up after ${result.meta.attempts} attempts. Nothing bad was saved. Last error: ${result.error}`);
}
console.log(`\nTokens used in total: ${result.meta.usage.total_tokens} (retries cost extra tokens)`);
