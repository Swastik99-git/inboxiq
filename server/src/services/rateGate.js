// Bulk mode's traffic light: waits BEFORE an AI call when the provider's limits
// say the call would be refused (429), instead of sending it and being told off.
//
// Groq tells us its limits in every response's headers:
//   x-ratelimit-remaining-tokens   7966      tokens left this minute (free tier: 8000/min)
//   x-ratelimit-reset-tokens       255ms     when the token count refills
//   x-ratelimit-remaining-requests 9         requests left TODAY (free tier: 100/day)
//   x-ratelimit-reset-requests     21h50m24s when the daily count resets
// Ollama sends none of these: then the gate never waits.

/** "21h50m24s" / "2m59.5s" / "7.66s" / "255ms" → milliseconds. Unknown → 0. */
export function parseResetMs(text) {
  if (!text) return 0;
  const units = { h: 3_600_000, m: 60_000, s: 1000, ms: 1 };
  let total = 0;
  for (const [, n, unit] of String(text).matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g)) total += Number(n) * units[unit];
  return Math.ceil(total);
}

/** Reads the rate-limit headers (a fetch Headers object). No headers → null. */
export function readRateHeaders(headers) {
  const get = (name) => headers?.get?.(name);
  if (get("x-ratelimit-remaining-tokens") == null) return null;
  return {
    limitTokens: Number(get("x-ratelimit-limit-tokens")),
    remainingTokens: Number(get("x-ratelimit-remaining-tokens")),
    resetTokensMs: parseResetMs(get("x-ratelimit-reset-tokens")),
    limitRequests: Number(get("x-ratelimit-limit-requests")),
    remainingRequests: Number(get("x-ratelimit-remaining-requests")),
    resetRequestsMs: parseResetMs(get("x-ratelimit-reset-requests")),
  };
}

/** Thrown when the daily request quota is used up: waiting hours makes no sense, so the batch stops. */
export class QuotaExhaustedError extends Error {
  constructor(resetMs) {
    const hours = Math.round((resetMs / 3_600_000) * 10) / 10;
    super(`The AI provider's daily request limit is used up. It resets in about ${hours} h.`);
    this.name = "QuotaExhaustedError";
    this.resetMs = resetMs;
  }
}

const realSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param {object} [options]
 * @param {number} [options.firstEstimate]  tokens we expect one call to use before we have measured any
 * @param {number} [options.maxWaitMs]      longer than this → give up (QuotaExhaustedError) instead of waiting
 * @param {Function} [options.onWait]       called with ms before each wait (bulk jobs show it in the dashboard)
 * @param {Function} [options.sleep]        tests pass a fake that doesn't really wait
 * @param {Function} [options.now]          tests pass a fake clock
 */
export function createRateGate({ firstEstimate = 2500, maxWaitMs = 120_000, onWait = () => {}, sleep = realSleep, now = Date.now } = {}) {
  let limits = null; // the latest headers, plus when we saw them
  let seenAt = 0;
  let reserved = 0; // tokens promised to calls that are still running (concurrency > 1)
  let estimate = firstEstimate; // average tokens per call, measured as we go
  let calls = 0;
  const stats = { calls: 0, waits: 0, waitedMs: 0 };

  async function wait(ms) {
    stats.waits++;
    stats.waitedMs += ms;
    onWait(ms);
    await sleep(ms);
  }

  async function before() {
    if (!limits) return; // no information yet (first call, or Ollama): just go
    const elapsed = now() - seenAt;

    // Daily request quota.
    const requestsBack = limits.resetRequestsMs - elapsed;
    if (limits.remainingRequests <= 0 && requestsBack > 0) {
      if (requestsBack > maxWaitMs) throw new QuotaExhaustedError(requestsBack);
      await wait(requestsBack);
      limits = null;
      return;
    }

    // Per-minute token budget: is there room for one more call?
    const tokensBack = limits.resetTokensMs - elapsed;
    if (limits.remainingTokens - reserved < estimate && tokensBack > 0) {
      await wait(Math.min(tokensBack + 250, maxWaitMs)); // +250 ms: a little safety margin
      limits = null; // the window has refilled; the next response tells us the new numbers
    }
  }

  function after(rateLimit, usedTokens) {
    if (usedTokens > 0) {
      calls++;
      estimate = Math.round(estimate + (usedTokens - estimate) / calls); // running average
    }
    if (rateLimit) {
      limits = rateLimit;
      seenAt = now();
    }
  }

  return {
    stats,
    get estimate() {
      return estimate;
    },
    /** Wraps a completeJson-style function so every call goes through the gate. */
    wrap(complete) {
      return async (request) => {
        await before();
        reserved += estimate;
        stats.calls++;
        try {
          const raw = await complete(request);
          after(raw.rateLimit, raw.usage?.total_tokens ?? 0);
          return raw;
        } finally {
          reserved -= estimate;
          if (reserved < 0) reserved = 0;
        }
      };
    },
  };
}
