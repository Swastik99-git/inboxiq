// One triaged email: the original email + the AI's validated result + how it was made.

import mongoose from "mongoose";
import { CATEGORIES, PRIORITIES, SENTIMENTS } from "../schemas/triage.schema.js";

// MongoDB sorts strings alphabetically ("high" < "low" < "medium" < "urgent"),
// which is NOT importance order. So we also store a number: urgent = 0 ... low = 3.
export const STATUSES = ["open", "done"];

export const priorityRank = (priority) => PRIORITIES.indexOf(priority);

const triageSchema = new mongoose.Schema(
  {
    // Which browser owns this entry (see middleware/clientId.js).
    clientId: { type: String, required: true, index: true },
    source: { type: String, enum: ["paste", "gmail", "demo"], default: "paste" }, // demo = sample data (public demo)
    gmailId: { type: String }, // only for source "gmail": stops the same message being imported twice

    email: {
      from: { type: String, default: "" },
      subject: { type: String, default: "" },
      body: { type: String, required: true },
      date: { type: Date, default: null }, // when the email arrived (Gmail import only)
    },

    // The AI's answer, already checked by Zod (same fields as TriageSchema).
    result: {
      category: { type: String, enum: CATEGORIES, required: true },
      priority: { type: String, enum: PRIORITIES, required: true },
      sentiment: { type: String, enum: SENTIMENTS, required: true },
      company: { type: String, default: null },
      role: { type: String, default: null },
      deadline: { type: String, default: null },
      summary: { type: String, required: true },
      actionItems: { type: [String], default: [] },
      needsReply: { type: Boolean, required: true },
      draftReply: { type: String, default: null },
    },
    priorityRank: { type: Number, required: true, min: 0, max: PRIORITIES.length - 1 },
    // Job-tracker state, set by you in the dashboard: "done" = handled (replied, test finished...).
    status: { type: String, enum: STATUSES, default: "open" },

    // How the result was made: needed later to compare prompt versions and costs.
    meta: {
      promptVersion: String,
      model: String,
      attempts: Number,
      ms: Number,
      totalTokens: Number,
    },
  },
  { timestamps: true }
);

// The dashboard query: "my emails, most important first, newest first".
triageSchema.index({ clientId: 1, status: 1, priorityRank: 1, createdAt: -1 });

// One Gmail message can be saved only once per owner. "partial" = the rule only
// applies to entries that HAVE a gmailId (pasted emails don't).
triageSchema.index(
  { clientId: 1, gmailId: 1 },
  { unique: true, partialFilterExpression: { gmailId: { $type: "string" } } }
);

export const Triage = mongoose.model("Triage", triageSchema);

/** The fields for Triage.create() from an email and a successful triageEmail() outcome. */
export function toTriageDoc({ clientId, email, outcome, source = "paste", gmailId, date }) {
  return {
    clientId,
    source,
    ...(gmailId ? { gmailId } : {}),
    email: { from: email.from ?? "", subject: email.subject ?? "", body: email.body, ...(date ? { date } : {}) },
    result: outcome.data,
    priorityRank: priorityRank(outcome.data.priority),
    meta: {
      promptVersion: outcome.meta.promptVersion,
      model: outcome.meta.model,
      attempts: outcome.meta.attempts,
      ms: outcome.meta.ms,
      totalTokens: outcome.meta.usage.total_tokens,
    },
  };
}
