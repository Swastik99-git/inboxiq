// Milestone 1: triage the made-up sample emails and print the results.
// Run:   npm run triage:samples          (all emails)
//        npm run triage:samples -- s6    (just one, by id)

import { sampleEmails } from "../data/sample-emails.js";
import { triageEmail } from "../src/services/triage.service.js";

const onlyId = process.argv[2];
const emails = onlyId ? sampleEmails.filter((e) => e.id === onlyId) : sampleEmails;
if (emails.length === 0) {
  console.error(`No sample email with id "${onlyId}".`);
  process.exit(1);
}

let failures = 0;
const summary = [];

// One at a time on purpose: free tiers have rate limits (bulk mode comes in Milestone 7).
for (const email of emails) {
  console.log(`\n=== ${email.id}: ${email.subject}`);
  try {
    const result = await triageEmail(email);
    const { meta } = result;
    console.log(`(${meta.promptVersion}, ${meta.model}, ${meta.ms} ms, ${meta.usage?.total_tokens ?? "?"} tokens)`);
    if (result.ok) {
      console.log(JSON.stringify(result.data, null, 2));
      const { category, priority, sentiment, company } = result.data;
      summary.push({ id: email.id, category, priority, sentiment, company });
    } else {
      failures++;
      console.log(`❌ ${result.error}\nRaw answer: ${result.raw}`);
      summary.push({ id: email.id, category: "FAILED" });
    }
  } catch (err) {
    // Network errors, wrong API key, rate limits, Ollama not running...
    failures++;
    console.log(`❌ Request failed: ${err.status ?? ""} ${err.message}`);
    // Groq rejects answers that break the schema and shows what the model tried to write.
    const attempt = err.error?.failed_generation;
    if (attempt) console.log(`   Model's rejected attempt: ${String(attempt).slice(0, 500)}`);
    summary.push({ id: email.id, category: "ERROR" });
  }
}

console.log("\nSummary:");
console.table(summary);
process.exitCode = failures ? 1 : 0;
