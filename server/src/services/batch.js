// Runs one async job per item with at most `concurrency` running at the same time
// (a small "worker pool"). One failing item never stops the others, EXCEPT a
// QuotaExhaustedError: then nothing else can succeed today, so the rest are skipped.

import { QuotaExhaustedError } from "./rateGate.js";

/**
 * @template T, R
 * @param {T[]} items
 * @param {(item: T, index: number) => Promise<R>} worker
 * @param {{ concurrency?: number, onSettled?: (outcome: object) => void | Promise<void> }} [options]
 * @returns {Promise<Array<{ index: number, status: "done" | "failed" | "skipped", value?: R, error?: string }>>}
 */
export async function runBatch(items, worker, { concurrency = 1, onSettled = () => {} } = {}) {
  const results = new Array(items.length);
  let next = 0;
  let stopReason = null;

  async function settle(outcome) {
    results[outcome.index] = outcome;
    await onSettled(outcome);
  }

  async function workerLoop() {
    while (next < items.length) {
      const index = next++;
      if (stopReason) {
        await settle({ index, status: "skipped", error: stopReason });
        continue;
      }
      try {
        await settle({ index, status: "done", value: await worker(items[index], index) });
      } catch (err) {
        if (err instanceof QuotaExhaustedError) stopReason = err.message;
        await settle({ index, status: err instanceof QuotaExhaustedError ? "skipped" : "failed", error: err.message });
      }
    }
  }

  const workers = Array.from({ length: Math.max(1, Math.min(concurrency, items.length)) }, workerLoop);
  await Promise.all(workers);
  return results;
}
