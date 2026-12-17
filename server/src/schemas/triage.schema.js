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

export const TriageSchema = z.object({
  category: z.enum(CATEGORIES),
  priority: z.enum(PRIORITIES),
  sentiment: z.enum(SENTIMENTS),
  // null when the email doesn't say. Every field is "required" because strict
  // structured outputs need that; "unknown" is expressed as null, not a missing key.
  company: z.string().nullable(),
  role: z.string().nullable(),
  deadline: z.string().nullable(), // as written in the email, e.g. "Friday 5 pm"
  summary: z.string(),
  actionItems: z.array(z.string()),
  needsReply: z.boolean(),
  draftReply: z.string().nullable(), // null when no reply is needed
});

// The JSON Schema version sent to the model. We drop "$schema" because some
// providers reject unknown top-level keys in strict mode.
const { $schema, ...jsonSchema } = z.toJSONSchema(TriageSchema);
export const triageJsonSchema = jsonSchema;
