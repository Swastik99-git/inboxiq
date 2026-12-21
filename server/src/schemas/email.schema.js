// What a client may send to POST /api/triage: one pasted email.
// Limits protect the AI (tokens cost quota) and the database.

import { z } from "zod";
import { CATEGORIES } from "./triage.schema.js";

export const EmailInputSchema = z.object({
  from: z.string().trim().max(320).default(""), // optional: you may paste only the body
  subject: z.string().trim().max(300).default(""),
  body: z.string({ error: "Paste the email text" }).trim().min(1, "Paste the email text").max(20_000, "Email is too long (max 20,000 characters)"),
});

// Query string for GET /api/triage. Values arrive as strings, so coerce numbers.
export const ListQuerySchema = z.object({
  category: z.enum(CATEGORIES).optional(),
  status: z.enum(["open", "done", "all"]).default("open"), // the dashboard shows open items unless asked
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

// PATCH /api/triage/:id: the only thing you can change is the tracker status.
// (.strict() rejects unknown fields, so nobody can overwrite the AI result or clientId this way.)
export const UpdateTriageSchema = z.object({ status: z.enum(["open", "done"]) }).strict();

// POST /api/triage/bulk: 1 to `max` emails in one go (BULK_MAX in .env, 20 at most).
export const bulkInputSchema = (max) =>
  z.object({
    emails: z
      .array(EmailInputSchema)
      .min(1, "Add at least one email")
      .max(max, `At most ${max} emails per batch`),
  });
