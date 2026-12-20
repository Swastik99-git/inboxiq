// The rate gate and the batch runner, with a fake clock and a fake sleep: no real waiting, no AI.

import { describe, it, expect } from "vitest";
import { parseResetMs, readRateHeaders, createRateGate, QuotaExhaustedError } from "../src/services/rateGate.js";
import { runBatch } from "../src/services/batch.js";

const limits = (overrides = {}) => ({
  limitTokens: 8000,
  remainingTokens: 8000,
  resetTokensMs: 1000,
  limitRequests: 100,
  remainingRequests: 50,
  resetRequestsMs: 3_600_000,
  ...overrides,
});

/** A fake LLM call that returns these limits and uses `tokens` tokens. */
const fakeCall = (rateLimit, tokens = 2000) => async () => ({ text: "{}", usage: { total_tokens: tokens }, rateLimit });

function fakeTime() {
  let t = 0;
  const slept = [];
  return { now: () => t, sleep: async (ms) => { slept.push(ms); t += ms; }, slept };
}

describe("parseResetMs", () => {
  it.each([
    ["255ms", 255],
    ["7.66s", 7660],
    ["2m59.5s", 179_500],
    ["21h50m24s", 78_624_000],
    ["", 0],
    [undefined, 0],
  ])("%s → %d ms", (text, ms) => expect(parseResetMs(text)).toBe(ms));
});

describe("readRateHeaders", () => {
  it("reads Groq's headers", () => {
    const h = new Headers({
      "x-ratelimit-limit-tokens": "8000",
      "x-ratelimit-remaining-tokens": "7966",
      "x-ratelimit-reset-tokens": "255ms",
      "x-ratelimit-limit-requests": "100",
      "x-ratelimit-remaining-requests": "9",
      "x-ratelimit-reset-requests": "21h50m24s",
    });
    expect(readRateHeaders(h)).toEqual({
      limitTokens: 8000,
      remainingTokens: 7966,
      resetTokensMs: 255,
      limitRequests: 100,
      remainingRequests: 9,
      resetRequestsMs: 78_624_000,
    });
  });

  it("returns null without headers (Ollama)", () => {
    expect(readRateHeaders(new Headers())).toBeNull();
  });
});

describe("createRateGate", () => {
  it("never waits when there are no limit headers (Ollama)", async () => {
    const time = fakeTime();
    const gate = createRateGate({ ...time });
    const call = gate.wrap(fakeCall(null));
    for (let i = 0; i < 5; i++) await call({});
    expect(time.slept).toEqual([]);
    expect(gate.stats.calls).toBe(5);
  });

  it("goes straight on while there are enough tokens left this minute", async () => {
    const time = fakeTime();
    const gate = createRateGate({ ...time });
    await gate.wrap(fakeCall(limits({ remainingTokens: 6000 })))({});
    await gate.wrap(fakeCall(limits({ remainingTokens: 4000 })))({});
    expect(time.slept).toEqual([]);
  });

  it("waits for the token window to refill when the next call would not fit", async () => {
    const time = fakeTime();
    const waits = [];
    const gate = createRateGate({ ...time, onWait: (ms) => waits.push(ms) });
    await gate.wrap(fakeCall(limits({ remainingTokens: 1500, resetTokensMs: 20_000 })))({}); // used 2000, 1500 left
    await gate.wrap(fakeCall(limits()))({});
    expect(time.slept).toEqual([20_250]); // reset time + safety margin
    expect(waits).toEqual([20_250]);
    expect(gate.stats).toMatchObject({ waits: 1, waitedMs: 20_250 });
  });

  it("learns how many tokens a call really uses", async () => {
    const gate = createRateGate({ firstEstimate: 2500 });
    await gate.wrap(fakeCall(null, 1000))({});
    await gate.wrap(fakeCall(null, 2000))({});
    expect(gate.estimate).toBe(1500);
  });

  it("stops with QuotaExhaustedError when the DAILY requests are used up", async () => {
    const time = fakeTime();
    const gate = createRateGate({ ...time });
    await gate.wrap(fakeCall(limits({ remainingRequests: 0, resetRequestsMs: 5 * 3_600_000 })))({});
    await expect(gate.wrap(fakeCall(limits()))({})).rejects.toBeInstanceOf(QuotaExhaustedError);
    expect(time.slept).toEqual([]); // it does not sit and wait 5 hours
  });

  it("waits instead when the request quota comes back soon", async () => {
    const time = fakeTime();
    const gate = createRateGate({ ...time });
    await gate.wrap(fakeCall(limits({ remainingRequests: 0, resetRequestsMs: 30_000 })))({});
    await gate.wrap(fakeCall(limits()))({});
    expect(time.slept).toEqual([30_000]);
  });
});

describe("runBatch", () => {
  const delay = (ms) => new Promise((r) => setTimeout(r, ms));

  it("keeps results in input order and never runs more than `concurrency` at once", async () => {
    let running = 0;
    let maxRunning = 0;
    const results = await runBatch(
      [30, 5, 20, 1, 10],
      async (ms) => {
        running++;
        maxRunning = Math.max(maxRunning, running);
        await delay(ms);
        running--;
        return ms * 2;
      },
      { concurrency: 2 }
    );
    expect(maxRunning).toBe(2);
    expect(results.map((r) => r.value)).toEqual([60, 10, 40, 2, 20]);
  });

  it("one failing item does not stop the others", async () => {
    const results = await runBatch([1, 2, 3], async (n) => {
      if (n === 2) throw new Error("bad email");
      return n;
    });
    expect(results.map((r) => r.status)).toEqual(["done", "failed", "done"]);
    expect(results[1].error).toBe("bad email");
  });

  it("skips everything left after the daily quota runs out", async () => {
    const settled = [];
    const results = await runBatch(
      [1, 2, 3, 4],
      async (n) => {
        if (n === 2) throw new QuotaExhaustedError(3_600_000);
        return n;
      },
      { onSettled: (o) => settled.push(o.status) }
    );
    expect(results.map((r) => r.status)).toEqual(["done", "skipped", "skipped", "skipped"]);
    expect(results[3].error).toMatch(/daily request limit/);
    expect(settled).toHaveLength(4);
  });
});
