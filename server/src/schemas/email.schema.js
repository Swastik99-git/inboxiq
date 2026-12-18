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
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
