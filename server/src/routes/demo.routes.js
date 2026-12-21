// Public demo helpers (Milestone 9).
//   GET  /api/config     → what the dashboard needs to know about this server (no client id needed)
//   POST /api/demo/seed  → fills THIS browser's empty list with pre-triaged made-up emails.
//                          No AI call: visitors can explore the dashboard without using the
//                          shared Groq quota (100 requests/day). Only when DEMO_MODE=true.

import { Router } from "express";
import { readFileSync } from "node:fs";
import { env } from "../config/env.js";
import { Triage, priorityRank } from "../models/Triage.js";
import { requireClientId } from "../middleware/clientId.js";
import { HttpError } from "../utils/publicError.js";

const samples = JSON.parse(readFileSync(new URL("../../data/demo-triages.json", import.meta.url), "utf8"));

export const configRouter = Router();
configRouter.get("/", (req, res) => {
  res.json({ demoMode: env.DEMO_MODE, bulkMax: env.BULK_MAX });
});

export const demoRouter = Router();
demoRouter.post("/seed", requireClientId, async (req, res) => {
  if (!env.DEMO_MODE) throw new HttpError(404, "Sample data is only available on the demo server");
  if (await Triage.exists({ clientId: req.clientId })) {
    throw new HttpError(409, "Your list already has emails. Sample data is only added to an empty list.");
  }

  const now = Date.now();
  const docs = samples.map((s, i) => ({
    clientId: req.clientId,
    source: "demo",
    email: s.email,
    result: s.result,
    priorityRank: priorityRank(s.result.priority),
    meta: { ...s.meta, attempts: 1 },
    createdAt: new Date(now - i * 47 * 60_000), // spread over the last few hours, so times look natural
  }));
  await Triage.insertMany(docs);
  res.status(201).json({ inserted: docs.length });
});
