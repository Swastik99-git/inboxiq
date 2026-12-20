// Tests for the eval itself: if the marking is wrong, every score is wrong.

import { describe, it, expect } from "vitest";
import { dataset } from "../evals/dataset.js";
import { scoreOne, summarize } from "../evals/score.js";
import { CATEGORIES, PRIORITIES } from "../src/schemas/triage.schema.js";
import { EmailInputSchema } from "../src/schemas/email.schema.js";
import { getPrompt, prompts, DEFAULT_PROMPT } from "../src/prompts/index.js";

const want = { category: "interview_invite", priority: "urgent", needsReply: true };

describe("scoreOne", () => {
  it("all correct", () => {
    expect(scoreOne(want, { ...want })).toMatchObject({ allCorrect: true, missedImportant: false, priorityClose: true });
  });

  it("one level off is 'close' but not exact", () => {
    const m = scoreOne(want, { ...want, priority: "high" });
    expect(m).toMatchObject({ priority: false, priorityClose: true, allCorrect: false, missedImportant: false });
  });

  it("urgent shown as low = an important email buried", () => {
    const m = scoreOne(want, { ...want, priority: "low" });
    expect(m).toMatchObject({ priorityClose: false, missedImportant: true });
  });

  it("a low email shown as urgent is wrong, but not 'buried'", () => {
    const m = scoreOne({ ...want, priority: "low" }, { ...want, priority: "urgent" });
    expect(m).toMatchObject({ priority: false, missedImportant: false });
  });

  it("a failed triage counts as wrong everywhere", () => {
    expect(scoreOne(want, null)).toMatchObject({ failed: true, category: false, allCorrect: false, missedImportant: true });
  });
});

describe("summarize", () => {
  it("adds up correct answers and percentages", () => {
    const s = summarize([
      { expected: want, predicted: { ...want } },
      { expected: want, predicted: { ...want, category: "offer" } },
      { expected: { ...want, priority: "low" }, predicted: null },
      { expected: want, predicted: { ...want, priority: "medium" } },
    ]);
    expect(s.total).toBe(4);
    expect(s.category).toEqual({ correct: 2, pct: 50 });
    expect(s.allCorrect).toEqual({ correct: 1, pct: 25 });
    expect(s.failed).toBe(1);
    expect(s.missedImportant).toEqual({ count: 1, outOf: 3 });
  });
});

describe("the eval dataset (answer key)", () => {
  it("has 20 emails with unique ids", () => {
    expect(dataset).toHaveLength(20);
    expect(new Set(dataset.map((d) => d.id)).size).toBe(20);
  });

  it("uses only allowed labels", () => {
    for (const d of dataset) {
      expect(CATEGORIES, d.id).toContain(d.expected.category);
      expect(PRIORITIES, d.id).toContain(d.expected.priority);
      expect(typeof d.expected.needsReply, d.id).toBe("boolean");
    }
  });

  it("covers every category at least once", () => {
    const used = new Set(dataset.map((d) => d.expected.category));
    expect([...used].sort()).toEqual([...CATEGORIES].sort());
  });

  it("every email is a valid API input", () => {
    for (const d of dataset) expect(EmailInputSchema.safeParse(d.email).success, d.id).toBe(true);
  });

  it("uses only made-up addresses (reserved example domains)", () => {
    for (const d of dataset) expect(d.email.from, d.id).toMatch(/@([a-z0-9-]+\.)*example\.(com|org|net)$/);
  });
});

describe("prompt registry", () => {
  it("default is v4 (chosen from the Milestone 6 eval; change only with new eval results)", () => {
    expect(DEFAULT_PROMPT).toBe("v4");
  });

  it("returns a prompt by version and refuses unknown ones", () => {
    expect(getPrompt("v1")).toBe(prompts.v1);
    expect(getPrompt().version).toBe(DEFAULT_PROMPT);
    expect(() => getPrompt("v99")).toThrow(/Unknown prompt version "v99"/);
  });
});
