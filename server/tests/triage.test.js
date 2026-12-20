// The retry loop, tested with a FAKE LLM (no network, no cost).

import { describe, it, expect } from "vitest";
import { triageEmail } from "../src/services/triage.service.js";
import { sampleEmail, validTriage, rawAnswer, groqSchemaRejection, fakeLlm } from "./helpers.js";

describe("triageEmail", () => {
  it("returns the data on the first try when the answer is good", async () => {
    const llm = fakeLlm(rawAnswer(validTriage()));
    const result = await triageEmail(sampleEmail, { complete: llm.complete });

    expect(result.ok).toBe(true);
    expect(result.data.category).toBe("interview_invite");
    expect(result.meta.attempts).toBe(1);
    expect(llm.calls).toHaveLength(1);
  });

  it("wraps the email in <email> tags, apart from the instructions", async () => {
    const llm = fakeLlm(rawAnswer(validTriage()));
    await triageEmail(sampleEmail, { complete: llm.complete });

    const msgs = llm.calls[0].messages;
    const system = msgs[0];
    const user = msgs.at(-1); // the real email is always the LAST message (few-shot examples come before it)
    expect(system.role).toBe("system");
    expect(system.content).not.toContain(sampleEmail.body);
    expect(user.content).toMatch(/^<email>[\s\S]*Thursday[\s\S]*<\/email>/);
  });

  it("retries after a broken answer and tells the model what was wrong", async () => {
    const llm = fakeLlm(rawAnswer(validTriage({ priority: "super urgent" })), rawAnswer(validTriage()));
    const result = await triageEmail(sampleEmail, { complete: llm.complete });

    expect(result.ok).toBe(true);
    expect(result.meta.attempts).toBe(2);
    expect(result.failedAttempts[0].error).toMatch(/priority/);

    // The 2nd request = original messages + the bad answer + the feedback.
    const first = llm.calls[0].messages;
    const retry = llm.calls[1].messages;
    expect(retry).toHaveLength(first.length + 2);
    expect(retry.at(-2)).toMatchObject({ role: "assistant" });
    expect(retry.at(-2).content).toContain("super urgent");
    expect(retry.at(-1).role).toBe("user");
    expect(retry.at(-1).content).toMatch(/previous answer was invalid[\s\S]*priority/);
  });

  it("retries when the provider rejects the answer (Groq json_validate_failed)", async () => {
    const llm = fakeLlm(groqSchemaRejection(), rawAnswer(validTriage()));
    const result = await triageEmail(sampleEmail, { complete: llm.complete });

    expect(result.ok).toBe(true);
    expect(result.meta.attempts).toBe(2);
    expect(result.failedAttempts[0].error).toMatch(/provider rejected/);
  });

  it("gives up after maxAttempts and returns a clear error instead of bad data", async () => {
    const bad = rawAnswer("not json at all");
    const llm = fakeLlm(bad, bad, bad);
    const result = await triageEmail(sampleEmail, { complete: llm.complete, maxAttempts: 3 });

    expect(result.ok).toBe(false);
    expect(result.data).toBeUndefined();
    expect(result.error).toMatch(/not valid JSON/);
    expect(result.failedAttempts).toHaveLength(3);
    expect(llm.calls).toHaveLength(3);
  });

  it("does NOT retry other errors (wrong key, server down): they are thrown", async () => {
    const authError = Object.assign(new Error("401 Invalid API Key"), { status: 401 });
    const llm = fakeLlm(authError, rawAnswer(validTriage()));

    await expect(triageEmail(sampleEmail, { complete: llm.complete })).rejects.toThrow("Invalid API Key");
    expect(llm.calls).toHaveLength(1);
  });

  it("adds up token usage over all attempts", async () => {
    const llm = fakeLlm(rawAnswer("oops"), rawAnswer(validTriage()));
    const result = await triageEmail(sampleEmail, { complete: llm.complete });
    expect(result.meta.usage.total_tokens).toBe(300);
  });
});
