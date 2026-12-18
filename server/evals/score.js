// Marks the model's answers against the answer key. Pure functions: no AI, no network.

import { PRIORITIES } from "../src/schemas/triage.schema.js";

const IMPORTANT = new Set(["urgent", "high"]);

/** Marks ONE email. predicted is the triage result, or null if triage failed. */
export function scoreOne(expected, predicted) {
  if (!predicted) {
    return { failed: true, category: false, priority: false, priorityClose: false, needsReply: false, allCorrect: false, missedImportant: IMPORTANT.has(expected.priority) };
  }
  const distance = Math.abs(PRIORITIES.indexOf(expected.priority) - PRIORITIES.indexOf(predicted.priority));
  const category = predicted.category === expected.category;
  const priority = distance === 0;
  const needsReply = predicted.needsReply === expected.needsReply;
  return {
    failed: false,
    category,
    priority,
    priorityClose: distance <= 1, // e.g. "high" when we expected "urgent": not perfect, not terrible
    needsReply,
    allCorrect: category && priority && needsReply,
    // The worst mistake for a job seeker: an important email shown as medium/low, so it gets buried.
    missedImportant: IMPORTANT.has(expected.priority) && !IMPORTANT.has(predicted.priority),
  };
}

const pct = (n, d) => (d === 0 ? 0 : Math.round((n / d) * 100));

/** Totals over all emails. rows: [{ expected, predicted }] */
export function summarize(rows) {
  const marks = rows.map((r) => scoreOne(r.expected, r.predicted));
  const count = (key) => marks.filter((m) => m[key]).length;
  const total = rows.length;
  const important = rows.filter((r) => IMPORTANT.has(r.expected.priority)).length;

  return {
    total,
    failed: count("failed"),
    category: { correct: count("category"), pct: pct(count("category"), total) },
    priority: { correct: count("priority"), pct: pct(count("priority"), total) },
    priorityClose: { correct: count("priorityClose"), pct: pct(count("priorityClose"), total) },
    needsReply: { correct: count("needsReply"), pct: pct(count("needsReply"), total) },
    allCorrect: { correct: count("allCorrect"), pct: pct(count("allCorrect"), total) },
    missedImportant: { count: count("missedImportant"), outOf: important },
  };
}
