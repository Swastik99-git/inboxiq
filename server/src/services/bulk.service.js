// Bulk mode: triage up to 20 emails in the background.
//
//   POST /bulk ──▶ create a BulkJob (all items "queued") ──▶ answer 202 at once
//                      │
//                      └─▶ in the background: runBatch(concurrency 2)
//                             each email: rate gate ─▶ triageEmail ─▶ save Triage ─▶ update the job
//
// The job document in MongoDB IS the progress report the dashboard polls.

import { BulkJob } from "../models/BulkJob.js";
import { Triage, toTriageDoc } from "../models/Triage.js";
import { triageEmail } from "./triage.service.js";
import { completeJson as defaultComplete } from "./llm.service.js";
import { createRateGate } from "./rateGate.js";
import { runBatch } from "./batch.js";
import { env } from "../config/env.js";

/**
 * Creates the job and starts it. Returns the job right away, plus `done`,
 * a promise for when every email has been handled (the route ignores it; tests await it).
 */
export async function startBulkJob({ clientId, emails, complete = defaultComplete, concurrency = env.BULK_CONCURRENCY, gateOptions = {} }) {
  const job = await BulkJob.create({
    clientId,
    total: emails.length,
    items: emails.map((e, index) => ({ index, subject: e.subject })),
  });

  const done = processJob(job._id, { clientId, emails, complete, concurrency, gateOptions }).catch(async (err) => {
    // Should not happen (each email's errors are caught), but never leave a job "running" forever.
    console.error("[BULK] job crashed:", err);
    await BulkJob.updateOne({ _id: job._id }, { status: "interrupted", finishedAt: new Date(), waitingUntil: null });
  });

  return { job, done };
}

async function processJob(jobId, { clientId, emails, complete, concurrency, gateOptions }) {
  const setItem = (index, fields, inc = {}) =>
    BulkJob.updateOne(
      { _id: jobId, "items.index": index },
      { $set: Object.fromEntries(Object.entries(fields).map(([k, v]) => [`items.$.${k}`, v])), $inc: inc }
    );

  const gate = createRateGate({
    ...gateOptions,
    onWait: (ms) => {
      BulkJob.updateOne({ _id: jobId }, { waitingUntil: new Date(Date.now() + ms) }).catch(() => {});
    },
  });
  const gatedComplete = gate.wrap(complete);
  let totalTokens = 0;

  await runBatch(
    emails,
    async (email, index) => {
      await setItem(index, { status: "running" });
      await BulkJob.updateOne({ _id: jobId }, { waitingUntil: null });

      const outcome = await triageEmail(email, { complete: gatedComplete });
      totalTokens += outcome.meta.usage.total_tokens;
      if (!outcome.ok) throw new Error(`The AI could not produce a valid triage after ${outcome.meta.attempts} attempts.`);

      return Triage.create(toTriageDoc({ clientId, email, outcome }));
    },
    {
      concurrency,
      onSettled: async ({ index, status, value, error }) => {
        if (status === "done") {
          await setItem(index, { status, triageId: value._id, priority: value.result.priority, category: value.result.category }, { "counts.done": 1 });
        } else {
          await setItem(index, { status, error }, { [`counts.${status}`]: 1 });
        }
      },
    }
  );

  await BulkJob.updateOne(
    { _id: jobId },
    {
      status: "finished",
      finishedAt: new Date(),
      waitingUntil: null,
      stats: { calls: gate.stats.calls, waits: gate.stats.waits, waitedMs: gate.stats.waitedMs, totalTokens },
    }
  );
}

/** At startup: jobs still "running" were cut off by a restart (the work lived in memory). */
export async function markInterruptedJobs() {
  const { modifiedCount } = await BulkJob.updateMany(
    { status: "running" },
    { status: "interrupted", finishedAt: new Date(), waitingUntil: null }
  );
  return modifiedCount;
}
