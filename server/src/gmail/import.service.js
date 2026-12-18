// Import recent Gmail messages and triage them, one at a time.
// Dependencies are passed in (gmail API, triage function, Triage model), so tests can use fakes.

import { parseGmailMessage } from "./parse.js";
import { priorityRank } from "../models/Triage.js";

/** Gmail search: inbox, last N days, skipping Promotions and Social tabs. Same syntax as the Gmail search box. */
export function buildQuery({ days = 3, extra = "" } = {}) {
  return `in:inbox newer_than:${days}d -category:promotions -category:social ${extra}`.trim();
}

/**
 * @param {object} deps
 * @param {object} deps.gmail       the Gmail API client (users.messages.list / get)
 * @param {Function} deps.triage    triageEmail(email) from triage.service.js
 * @param {object} deps.Triage      the Mongoose model
 * @param {object} options
 * @param {string} options.clientId whose dashboard the results belong to
 * @param {string} options.query    Gmail search query
 * @param {number} options.max      most messages to look at
 * @param {Function} [options.onProgress]  called after each message with a short status
 */
export async function importGmail({ gmail, triage, Triage }, { clientId, query, max, onProgress = () => {} }) {
  const list = await gmail.users.messages.list({ userId: "me", q: query, maxResults: max });
  const ids = (list.data.messages ?? []).map((m) => m.id);
  const stats = { found: ids.length, imported: 0, skipped: 0, failed: 0 };

  for (const [i, gmailId] of ids.entries()) {
    const n = `${i + 1}/${ids.length}`;

    // Already triaged in an earlier run? Skip it: no second AI call.
    if (await Triage.exists({ clientId, gmailId })) {
      stats.skipped++;
      onProgress({ n, status: "skipped" });
      continue;
    }

    try {
      const { data: message } = await gmail.users.messages.get({ userId: "me", id: gmailId, format: "full" });
      const { date, ...email } = parseGmailMessage(message);
      const outcome = await triage({ from: email.from, subject: email.subject, body: email.body });

      if (!outcome.ok) {
        stats.failed++;
        onProgress({ n, status: "failed", subject: email.subject, error: outcome.error });
        continue;
      }

      await Triage.create({
        clientId,
        source: "gmail",
        gmailId,
        email: { from: email.from, subject: email.subject, body: email.body, date },
        result: outcome.data,
        priorityRank: priorityRank(outcome.data.priority),
        meta: {
          promptVersion: outcome.meta.promptVersion,
          model: outcome.meta.model,
          attempts: outcome.meta.attempts,
          ms: outcome.meta.ms,
          totalTokens: outcome.meta.usage.total_tokens,
        },
      });
      stats.imported++;
      onProgress({ n, status: "imported", subject: email.subject, result: outcome.data, ms: outcome.meta.ms });
    } catch (err) {
      // One bad message (or Ollama hiccup) must not stop the whole import.
      stats.failed++;
      onProgress({ n, status: "failed", error: err.message });
    }
  }
  return stats;
}
