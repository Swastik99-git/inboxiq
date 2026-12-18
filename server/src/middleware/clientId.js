// Identifies WHICH browser is calling, so each person only sees their own triaged emails.
//
// The React app creates a random UUID once, saves it in localStorage,
// and sends it with every request as the "X-Client-Id" header.
//
// ⚠️ This is NOT real authentication: anyone who copies the ID can read those
// emails. It's a simple way to keep users apart in a learning project without
// building login. A real product would use proper auth (JWT/sessions) here.

import { z } from "zod";
import { HttpError } from "../utils/publicError.js";

const clientIdSchema = z.uuid();

export function requireClientId(req, res, next) {
  const parsed = clientIdSchema.safeParse(req.get("X-Client-Id"));
  if (!parsed.success) {
    throw new HttpError(400, "Missing or invalid X-Client-Id header");
  }
  req.clientId = parsed.data;
  next();
}
