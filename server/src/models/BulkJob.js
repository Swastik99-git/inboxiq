// A bulk triage job: many emails, processed in the background, with live progress.
// The browser starts it (POST /api/triage/bulk → 202 + job id) and then asks
// "how far are you?" every second or two (GET /api/triage/bulk/:id). This is "polling".

import mongoose from "mongoose";

export const ITEM_STATUSES = ["queued", "running", "done", "failed", "skipped"];
export const JOB_STATUSES = ["running", "finished", "interrupted"];

const itemSchema = new mongoose.Schema(
  {
    index: { type: Number, required: true },
    subject: { type: String, default: "" },
    status: { type: String, enum: ITEM_STATUSES, default: "queued" },
    triageId: { type: mongoose.Schema.Types.ObjectId, ref: "Triage", default: null },
    priority: { type: String, default: null },
    category: { type: String, default: null },
    error: { type: String, default: null },
  },
  { _id: false }
);

const bulkJobSchema = new mongoose.Schema(
  {
    clientId: { type: String, required: true, index: true },
    status: { type: String, enum: JOB_STATUSES, default: "running" },
    total: { type: Number, required: true },
    counts: {
      done: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      skipped: { type: Number, default: 0 },
    },
    items: [itemSchema],
    // Set while the rate gate is waiting for the provider's limit to refill, so the dashboard can say so.
    waitingUntil: { type: Date, default: null },
    stats: {
      calls: { type: Number, default: 0 }, // AI calls, including retries
      waits: { type: Number, default: 0 },
      waitedMs: { type: Number, default: 0 },
      totalTokens: { type: Number, default: 0 },
    },
    finishedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Old jobs are only progress reports: MongoDB deletes them by itself after 7 days (a "TTL index").
// The triaged emails they created are separate Triage documents and stay.
bulkJobSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600 });

export const BulkJob = mongoose.model("BulkJob", bulkJobSchema);
