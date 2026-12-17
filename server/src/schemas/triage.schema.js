// The ONE description of a triage result.
// - Zod uses it to CHECK the model's answer (Milestone 2 adds retries).
// - z.toJSONSchema() turns it into a JSON Schema that we SEND to the model,
//   so the model knows the exact shape to return.
// One source of truth, like a Mongoose schema.

import { z } from "zod";

export const CATEGORIES = [
  "interview_invite", // a company wants to schedule or confirm an interview
  "recruiter_outreach", // a recruiter reaches out about a role, or asks for a call / your CV
  "assessment", // a coding test, take-home task or online assessment
  "offer", // a job offer or offer-letter discussion
  "rejection", // "we decided not to move forward"
  "application_received", // automatic "thanks for applying" confirmation
  "job_alert", // newsletters and job-board alerts (LinkedIn, Naukri, ...)
  "other", // anything else
];

export const PRIORITIES = ["urgent", "high", "medium", "low"];
export const SENTIMENTS = ["positive", "neutral", "negative"];

// Part 1: the SHAPE. Everything here can be expressed in JSON Schema,
// so it is also sent to the model.
export const TriageShape = z.object({
  category: z.enum(CATEGORIES),
  priority: z.enum(PRIORITIES),
  sentiment: z.enum(SENTIMENTS),
  // null when the email doesn't say. Every field is "required" because strict
  // structured outputs need that; "unknown" is expressed as null, not a missing key.
  company: z.string().max(100).nullable(),
  role: z.string().max(100).nullable(),
  deadline: z.string().max(100).nullable(), // as written in the email, e.g. "Friday 5 pm"
  summary: z.string().min(1).max(300),
  actionItems: z.array(z.string().min(1).max(200)).max(6),
  needsReply: z.boolean(),
  draftReply: z.string().max(2000).nullable(), // null when no reply is needed
});

// Part 2: RULES that connect fields. JSON Schema can't easily say
// "if needsReply is true, draftReply must be text", but Zod can.
// These rules are only checked on our side (they are not sent to the model),
// so the prompt must also state them in words.
export const TriageSchema = TriageShape.superRefine((t, ctx) => {
  if (t.needsReply && !t.draftReply?.trim()) {
    ctx.addIssue({ code: "custom", path: ["draftReply"], message: "needsReply is true, so draftReply must be a reply, not null or empty" });
  }
  if (!t.needsReply && t.draftReply !== null) {
    ctx.addIssue({ code: "custom", path: ["draftReply"], message: "needsReply is false, so draftReply must be null" });
  }
  const autoCategories = ["application_received", "job_alert"];
  if (autoCategories.includes(t.category) && t.priority === "urgent") {
    ctx.addIssue({ code: "custom", path: ["priority"], message: `${t.category} emails are automatic, so priority can't be urgent` });
  }
});

// The JSON Schema version sent to the model (built from the SHAPE only).
// We drop "$schema" because some providers reject unknown top-level keys in strict mode.
const { $schema, ...jsonSchema } = z.toJSONSchema(TriageShape);
export const triageJsonSchema = jsonSchema;

/** Turns Zod issues into one short, readable line (for logs and for the retry message). */
export function describeIssues(error) {
  return error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
}
