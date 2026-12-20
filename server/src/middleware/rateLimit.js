// Rate limiting: cap how many requests one IP address can make in a time window.
// Every triage costs AI tokens, and Groq's free tier allows only ~1000 output
// tokens per minute, so the triage endpoint gets a much stricter limit.

import { rateLimit } from "express-rate-limit";

const common = {
  standardHeaders: "draft-8", // tells clients their remaining quota (RateLimit header)
  legacyHeaders: false,
  // The test suite sends many requests in a few seconds on purpose; the fake AI costs nothing.
  skip: () => process.env.NODE_ENV === "test",
};

// Everything under /api: generous, just stops abuse.
export const apiLimiter = rateLimit({
  ...common,
  windowMs: 15 * 60 * 1000,
  limit: 300,
  message: { error: "Too many requests. Please slow down and try again in a few minutes." },
});

// POST /api/triage (the expensive part).
export const triageLimiter = rateLimit({
  ...common,
  windowMs: 60 * 1000,
  limit: 10,
  message: { error: "You're triaging emails too fast. Wait a minute and try again." },
});

// POST /api/triage/bulk: one job is up to 20 emails, so only a few jobs per hour.
export const bulkLimiter = rateLimit({
  ...common,
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: { error: "Too many bulk triages this hour. Try again later." },
});
