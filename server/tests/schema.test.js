// "Break the schema on purpose": each test damages ONE thing in a valid answer
// and checks that Zod catches it with a useful message.

import { describe, it, expect } from "vitest";
import { TriageSchema, triageJsonSchema } from "../src/schemas/triage.schema.js";
import { checkAnswer } from "../src/services/triage.service.js";
import { validTriage, rawAnswer } from "./helpers.js";

const errorFor = (data) => {
  const r = TriageSchema.safeParse(data);
  return r.success ? null : r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
};

describe("TriageSchema", () => {
  it("accepts a correct answer", () => {
    expect(errorFor(validTriage())).toBeNull();
  });

  it("rejects a priority that isn't in the list", () => {
    expect(errorFor(validTriage({ priority: "super urgent" }))).toMatch(/^priority:/);
  });

  it("rejects the wrong type (string instead of boolean)", () => {
    expect(errorFor(validTriage({ needsReply: "yes" }))).toMatch(/^needsReply:/);
  });

  it("rejects a missing field", () => {
    const { company, ...withoutCompany } = validTriage();
    expect(errorFor(withoutCompany)).toMatch(/^company:/);
  });

  it("strips extra, unknown fields (Zod default)", () => {
    // z.object() quietly REMOVES unknown keys. The JSON Schema we send says
    // additionalProperties: false, so strict providers won't add them anyway.
    const r = TriageSchema.safeParse(validTriage({ mood: "happy" }));
    expect(r.success).toBe(true);
    expect(r.data).not.toHaveProperty("mood");
  });

  it("rejects a summary that is too long", () => {
    expect(errorFor(validTriage({ summary: "x".repeat(301) }))).toMatch(/^summary:/);
  });

  // Cross-field rules: these are NOT in the JSON Schema, only in Zod.
  it("rejects needsReply: true without a draft reply", () => {
    expect(errorFor(validTriage({ draftReply: null }))).toMatch(/^draftReply: needsReply is true/);
  });

  it("rejects a draft reply when no reply is needed", () => {
    expect(errorFor(validTriage({ needsReply: false }))).toMatch(/^draftReply: needsReply is false/);
  });

  it("rejects an urgent job alert", () => {
    const alert = validTriage({ category: "job_alert", priority: "urgent", needsReply: false, draftReply: null });
    expect(errorFor(alert)).toMatch(/^priority: job_alert/);
  });
});

describe("JSON Schema sent to the model", () => {
  it("is generated from Zod, requires every field and allows no extra ones", () => {
    expect(triageJsonSchema.type).toBe("object");
    expect(triageJsonSchema.additionalProperties).toBe(false);
    expect(triageJsonSchema.required).toEqual(Object.keys(validTriage()));
    expect(triageJsonSchema.properties.priority.enum).toEqual(["urgent", "high", "medium", "low"]);
    expect(triageJsonSchema).not.toHaveProperty("$schema");
  });
});

describe("checkAnswer", () => {
  it("passes a good answer", () => {
    expect(checkAnswer(rawAnswer(validTriage())).ok).toBe(true);
  });

  it("catches text that isn't JSON", () => {
    expect(checkAnswer(rawAnswer("Sure! Here is the triage: category is billing")).error).toMatch(/not valid JSON/);
  });

  it("catches an answer cut off by max_tokens", () => {
    const cut = rawAnswer('{"category": "interview_inv', { finishReason: "length" });
    expect(checkAnswer(cut).error).toMatch(/cut off/);
  });

  it("catches valid JSON with the wrong shape", () => {
    expect(checkAnswer(rawAnswer({ category: "billing" })).error).toMatch(/broke these rules/);
  });
});
