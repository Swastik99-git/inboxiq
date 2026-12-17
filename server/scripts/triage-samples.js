// Triage the made-up sample emails and print the results.
// Since Milestone 2, broken answers are retried (up to 3 tries) and every failed try is shown.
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
    console.log(`(${meta.promptVersion}, ${meta.model}, ${meta.ms} ms, ${meta.usage.total_tokens} tokens, ${meta.attempts} attempt(s))`);
    for (const f of result.failedAttempts) console.log(`   ↻ attempt ${f.attempt} failed: ${f.error}`);
    if (result.ok) {
      console.log(JSON.stringify(result.data, null, 2));
      const { category, priority, sentiment, company } = result.data;
      summary.push({ id: email.id, category, priority, sentiment, company, attempts: meta.attempts });
    } else {
      failures++;
      console.log(`❌ ${result.error}\nRaw answer: ${result.raw}`);
      summary.push({ id: email.id, category: "FAILED", attempts: meta.attempts });
    }
  } catch (err) {
    // Network errors, wrong API key, rate limits, Ollama not running...
    failures++;
    console.log(`❌ Request failed: ${err.status ?? ""} ${err.message}`);
    summary.push({ id: email.id, category: "ERROR" });
  }
}

console.log("\nSummary:");
console.table(summary);
process.exitCode = failures ? 1 : 0;
