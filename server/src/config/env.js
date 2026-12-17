// Reads and CHECKS environment variables once, at startup ("fail fast"),
// the same pattern as Project 1. More variables (MongoDB, PORT) come in later milestones.

import { existsSync } from "node:fs";
import { z } from "zod";

if (process.env.NODE_ENV !== "test" && existsSync(".env")) {
  process.loadEnvFile(".env");
}

const envSchema = z.object({
  // Any OpenAI-compatible endpoint: Groq (made-up emails only) or local Ollama (your real emails).
  LLM_BASE_URL: z.string().url(),
  LLM_API_KEY: z.string().min(1),
  LLM_MODEL: z.string().min(1),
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
