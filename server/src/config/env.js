// Reads and CHECKS environment variables once, at startup ("fail fast"),
// the same pattern as Project 1.

import { existsSync } from "node:fs";
import { z } from "zod";

if (process.env.NODE_ENV !== "test" && existsSync(".env")) {
  process.loadEnvFile(".env");
}

// "a,b , c" → ["a", "b", "c"]. Missing or empty → the fallback list.
// (Zod 4 gotcha from Project 1: a .default() value SKIPS .transform(),
// so "missing" is handled inside the transform instead.)
const commaList = (fallback) =>
  z
    .string()
    .optional()
    .transform((s) => {
      const items = (s ?? "").split(",").map((x) => x.trim()).filter(Boolean);
      return items.length ? items : fallback;
    });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(5000),
  // Which websites may call this API from a browser (CORS). Comma-separated.
  CLIENT_ORIGIN: commaList(["http://localhost:5173"]),
  // Local MongoDB for your real emails. Atlas only ever holds the made-up demo data.
  MONGODB_URI: z.string().startsWith("mongodb", "must be a MongoDB connection string"),

  // Any OpenAI-compatible endpoint: Groq (made-up emails only) or local Ollama (your real emails).
  LLM_BASE_URL: z.string().url(),
  LLM_API_KEY: z.string().min(1),
  LLM_MODEL: z.string().min(1),

  // Gmail import (Milestone 4) ALWAYS uses this local model, whatever LLM_* says,
  // so real emails can't reach a cloud AI by mistake. (privacyGuard.js double-checks.)
  LOCAL_LLM_BASE_URL: z.string().url().default("http://localhost:11434/v1"),
  LOCAL_LLM_MODEL: z.string().min(1).default("llama3.2:3b"),
  // Whose dashboard imported emails go to: the X-Client-Id your browser will use.
  OWNER_CLIENT_ID: z.uuid().optional(),

  // Bulk mode (Milestone 8): how many emails go to the AI at the same time.
  // 2 suits Groq's free tier (8000 tokens/min ≈ 3 emails/min with prompt v4); use 1 for Ollama on a laptop.
  BULK_CONCURRENCY: z.coerce.number().int().min(1).max(4).default(2),
  // Most emails in one bulk job (the public demo uses a smaller number to save the shared AI quota).
  BULK_MAX: z.coerce.number().int().min(1).max(20).default(20),

  // Public demo (Milestone 9): shows a "made-up emails only" banner and lets visitors
  // load pre-triaged sample emails without any AI call. Never set this on your own PC.
  DEMO_MODE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("❌ Invalid or missing environment variables:");
  for (const issue of result.error.issues) {
    console.error(`   - ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = result.data;
