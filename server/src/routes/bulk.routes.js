// /api/triage/bulk: start a bulk job and check its progress.

import { Router } from "express";
import mongoose from "mongoose";
import { bulkInputSchema } from "../schemas/email.schema.js";
import { env } from "../config/env.js";
import { BulkJob } from "../models/BulkJob.js";
import { startBulkJob } from "../services/bulk.service.js";
import { HttpError } from "../utils/publicError.js";

export const bulkRouter = Router();

// POST /api/triage/bulk  { emails: [{ from?, subject?, body }, ...] }  →  202 + the job
// 202 Accepted = "got it, working on it": the triage happens AFTER this response.
bulkRouter.post("/", async (req, res) => {
  const { emails } = bulkInputSchema(env.BULK_MAX).parse(req.body);

  // One bulk job at a time per browser: two at once would only fight over the same rate limit.
  if (await BulkJob.exists({ clientId: req.clientId, status: "running" })) {
    throw new HttpError(409, "A bulk triage is already running. Wait for it to finish.");
  }

  const { job } = await startBulkJob({ clientId: req.clientId, emails });
  res.status(202).json(job);
});

// GET /api/triage/bulk/:jobId  →  the job with per-email progress
bulkRouter.get("/:jobId", async (req, res) => {
  const { jobId } = req.params;
  const job = mongoose.isValidObjectId(jobId) ? await BulkJob.findOne({ _id: jobId, clientId: req.clientId }).lean() : null;
  if (!job) throw new HttpError(404, "Bulk job not found");
  res.json(job);
});
