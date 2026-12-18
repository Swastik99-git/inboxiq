// Import your recent Gmail messages and triage them with the LOCAL model (Ollama).
//
// Run:  npm run gmail:import                     last 3 days, up to 10 emails
//       npm run gmail:import -- --days 7 --max 20
//       npm run gmail:import -- --query "from:linkedin.com"   (Gmail search syntax, added to the defaults)
//
// Real emails stay on this PC: the privacy guard refuses to run unless both the model
// (LOCAL_LLM_BASE_URL) and the database (MONGODB_URI) are local.
// Slow on purpose: llama3.2:3b on this laptop takes ~40–100 s per email.

import { parseArgs } from "node:util";
import { gmail as gmailApi } from "@googleapis/gmail";
import { env } from "../src/config/env.js";
import { connectDB, disconnectDB } from "../src/db.js";
import { Triage } from "../src/models/Triage.js";
import { triageEmail } from "../src/services/triage.service.js";
import { completeJsonLocal } from "../src/services/llm.service.js";
import { getAuthorizedClient } from "../src/gmail/auth.js";
import { checkRealEmailPrivacy } from "../src/gmail/privacyGuard.js";
import { importGmail, buildQuery } from "../src/gmail/import.service.js";

const { values: args } = parseArgs({
  options: {
    days: { type: "string", default: "3" },
    max: { type: "string", default: "10" },
    query: { type: "string", default: "" },
  },
});
const days = Math.min(Math.max(Number.parseInt(args.days, 10) || 3, 1), 30);
const max = Math.min(Math.max(Number.parseInt(args.max, 10) || 10, 1), 50);

// 1. Privacy guard
const problems = checkRealEmailPrivacy({ LLM_BASE_URL: env.LOCAL_LLM_BASE_URL, MONGODB_URI: env.MONGODB_URI });
if (problems.length) {
  console.error("🛑 Not importing real emails:");
  for (const p of problems) console.error(`   - ${p}`);
  process.exit(1);
}
if (!env.OWNER_CLIENT_ID) {
  console.error("🛑 Set OWNER_CLIENT_ID in .env (a UUID): it decides whose dashboard the emails appear on.");
  process.exit(1);
}

// 2. Gmail + database
let auth;
try {
  auth = getAuthorizedClient();
} catch (err) {
  console.error(`🛑 ${err.message}`);
  process.exit(1);
}
const gmail = gmailApi({ version: "v1", auth });
await connectDB(env.MONGODB_URI);

const query = buildQuery({ days, extra: args.query });
console.log(`📥 Gmail search: "${query}" (max ${max})`);
console.log(`🤖 Model: ${env.LOCAL_LLM_MODEL} (local). About 40–100 s per email: grab a chai.\n`);

const triage = (email) => triageEmail(email, { complete: completeJsonLocal });

try {
  const stats = await importGmail(
    { gmail, triage, Triage },
    {
      clientId: env.OWNER_CLIENT_ID,
      query,
      max,
      onProgress: ({ n, status, subject, result, error, ms }) => {
        if (status === "skipped") console.log(`[${n}] ↷ already imported`);
        else if (status === "failed") console.log(`[${n}] ❌ ${subject ?? ""} (${error})`);
        else console.log(`[${n}] ✅ ${result.priority.padEnd(6)} ${result.category.padEnd(20)} ${subject} (${Math.round(ms / 1000)} s)`);
      },
    }
  );
  console.log(`\nDone: ${stats.found} found, ${stats.imported} imported, ${stats.skipped} already there, ${stats.failed} failed.`);
  if (stats.failed) process.exitCode = 1;
} catch (err) {
  // e.g. expired token (invalid_grant) or Gmail API not enabled
  console.error(`❌ Import stopped: ${err.message}`);
  if (/invalid_grant/.test(err.message)) {
    console.error("   Your Gmail login expired (test apps: every 7 days). Run: npm run gmail:auth");
  }
  process.exitCode = 1;
} finally {
  await disconnectDB();
}
