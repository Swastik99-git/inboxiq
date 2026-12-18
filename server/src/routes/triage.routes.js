// /api/triage: triage a pasted email, list results (most important first), get one, delete one.
// Every query filters by req.clientId, so a browser only ever sees its own emails.

import { Router } from "express";
import mongoose from "mongoose";
import { EmailInputSchema, ListQuerySchema } from "../schemas/email.schema.js";
import { triageEmail } from "../services/triage.service.js";
import { Triage, priorityRank } from "../models/Triage.js";
import { HttpError } from "../utils/publicError.js";

export const triageRouter = Router();

// POST /api/triage  { from?, subject?, body }  →  201 + the saved triage
triageRouter.post("/", async (req, res) => {
  const email = EmailInputSchema.parse(req.body); // ZodError → 400 (errorHandler)

  const outcome = await triageEmail(email); // retries broken answers itself
  if (!outcome.ok) {
    // The AI failed 3 times. Nothing is saved: bad data never reaches the database.
    console.error("[TRIAGE] gave up:", outcome.failedAttempts.map((f) => f.error).join(" | "));
    throw new HttpError(502, `The AI could not produce a valid triage after ${outcome.meta.attempts} attempts. Please try again.`);
  }

  const doc = await Triage.create({
    clientId: req.clientId,
    email,
    result: outcome.data,
    priorityRank: priorityRank(outcome.data.priority),
    meta: {
      promptVersion: outcome.meta.promptVersion,
      model: outcome.meta.model,
      attempts: outcome.meta.attempts,
      ms: outcome.meta.ms,
      totalTokens: outcome.meta.usage.total_tokens,
    },
  });

  res.status(201).json(doc);
});

// GET /api/triage?category=interview_invite&limit=50  →  most important first, then newest
triageRouter.get("/", async (req, res) => {
  const { category, limit } = ListQuerySchema.parse(req.query);
  const filter = { clientId: req.clientId };
  if (category) filter["result.category"] = category;

  const items = await Triage.find(filter)
    .sort({ priorityRank: 1, createdAt: -1 })
    .limit(limit)
    .select("-email.body") // the list doesn't need full email bodies; GET /:id has them
    .lean();

  res.json({ items });
});

// Finds one of THIS client's triages, or throws a 404.
// (Someone else's id gives the same 404, so ids can't be probed.)
async function findOwn(req) {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, "Triage not found");
  const doc = await Triage.findOne({ _id: id, clientId: req.clientId }).lean();
  if (!doc) throw new HttpError(404, "Triage not found");
  return doc;
}

// GET /api/triage/:id  →  the full entry, including the email body
triageRouter.get("/:id", async (req, res) => {
  res.json(await findOwn(req));
});

// DELETE /api/triage/:id  →  204
triageRouter.delete("/:id", async (req, res) => {
  const doc = await findOwn(req);
  await Triage.deleteOne({ _id: doc._id });
  res.status(204).end();
});
