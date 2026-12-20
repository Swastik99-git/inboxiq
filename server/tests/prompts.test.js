// Checks on the prompt versions themselves.

import { describe, it, expect } from "vitest";
import { prompts } from "../src/prompts/index.js";
import { TriageSchema } from "../src/schemas/triage.schema.js";
import { dataset } from "../evals/dataset.js";
import { triageEmail } from "../src/services/triage.service.js";
import { fakeLlm, rawAnswer, validTriage, sampleEmail } from "./helpers.js";

const domain = (from) => from.split("@")[1];
const words = (text) => new Set(text.toLowerCase().match(/[a-z]{4,}/g));

describe("every prompt version", () => {
  it.each(Object.entries(prompts))("%s has a version, a system prompt and wraps the email in <email> tags", (name, p) => {
    expect(p.version).toBe(name);
    expect(p.systemPrompt.length).toBeGreaterThan(200);
    expect(p.buildUserMessage(sampleEmail)).toMatch(/^<email>[\s\S]*<\/email>/);
  });
});

describe.each(["v3", "v4"])("%s few-shot examples", (name) => {
  const { examples } = prompts[name];

  it("every example answer is itself valid (a wrong example teaches a wrong answer)", () => {
    for (const ex of examples) {
      const r = TriageSchema.safeParse(ex.result);
      expect(r.success, `${ex.email.subject}: ${r.error?.message}`).toBe(true);
    }
  });

  it("do NOT reuse eval-set emails (that would leak the answers into the test)", () => {
    const evalDomains = new Set(dataset.map((d) => domain(d.email.from)));
    const evalSubjects = new Set(dataset.map((d) => d.email.subject.toLowerCase()));
    for (const ex of examples) {
      expect(evalDomains.has(domain(ex.email.from)), ex.email.from).toBe(false);
      expect(evalSubjects.has(ex.email.subject.toLowerCase()), ex.email.subject).toBe(false);
    }
  });

  it("are not near-copies of any eval email (less than half the words shared)", () => {
    for (const ex of examples) {
      const a = words(ex.email.body);
      for (const d of dataset) {
        const b = words(d.email.body);
        const shared = [...a].filter((w) => b.has(w)).length;
        expect(shared / a.size, `${ex.email.subject} vs ${d.id}`).toBeLessThan(0.5);
      }
    }
  });

  it("use only reserved example domains", () => {
    for (const ex of examples) expect(ex.email.from).toMatch(/@([a-z0-9-]+\.)*example\.(com|org|net)$/);
  });

  it("are sent as earlier chat turns: user email, then assistant JSON, before the real email", async () => {
    const llm = fakeLlm(rawAnswer(validTriage()));
    await triageEmail(sampleEmail, { prompt: prompts[name], complete: llm.complete });
    const msgs = llm.calls[0].messages;

    expect(msgs).toHaveLength(1 + examples.length * 2 + 1);
    expect(msgs[1]).toMatchObject({ role: "user" });
    expect(msgs[1].content).toContain(examples[0].email.subject);
    expect(JSON.parse(msgs[2].content)).toEqual(examples[0].result);
    expect(msgs.at(-1).content).toContain(sampleEmail.body);
  });
});

describe("v4", () => {
  it("replaces the priority rules with ordered steps", () => {
    expect(prompts.v4.systemPrompt).toMatch(/IN ORDER/);
    expect(prompts.v4.systemPrompt).not.toMatch(/These are ALWAYS low/); // v2's old wording is gone
  });

  it("repeats the safety reminder AFTER the email (sandwich defense)", () => {
    const msg = prompts.v4.buildUserMessage(sampleEmail);
    expect(msg.indexOf("Reminder:")).toBeGreaterThan(msg.indexOf("</email>"));
  });
});
