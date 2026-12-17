# InboxIQ: AI triage for a job-search inbox

When you apply for jobs every day, your inbox fills up with "we received your application" auto-replies,
job alerts, rejections and, hidden among them, the emails that matter: a recruiter asking for a call,
an interview slot to confirm, a coding test that expires on Sunday.

InboxIQ reads each email and returns **validated JSON**: category, priority, sentiment, company, role,
deadline, a one-line summary, action items and a draft reply. A dashboard sorted by priority (coming in
Milestone 7) turns that into a job tracker. **It never sends anything itself:** you read the draft and decide.

Project 2 of my AI-engineering roadmap (Phase 2: prompt engineering and structured outputs).

## Privacy rule

- The repo and all tests use **made-up emails only** (`example.com` addresses, fictional companies).
- Cloud free tiers (Groq) are used **only with those made-up emails**.
- Real emails (Gmail import, Milestone 4) are processed only with **local Ollama** and stored only in
  **local MongoDB**, so they never leave the PC. The deployed demo uses made-up emails only.

## How it works

```
sample email ──▶ prompt v1 (rules + email inside <email> XML tags)
             ──▶ LLM with response_format: json_schema (schema generated from Zod)
             ──▶ JSON.parse ──▶ Zod safeParse ──▶ result
                    │ broken? (cut off / not JSON / breaks a rule / provider rejected it)
                    └──▶ retry: same messages + the bad answer + "this was wrong because ..."
                         (up to 3 tries, then a clear error; bad data is never returned)
```

| File | What it does |
|---|---|
| `server/src/schemas/triage.schema.js` | The Zod schema, in two parts: the **shape** (sent to the model as JSON Schema via `z.toJSONSchema()`) and **cross-field rules** that JSON Schema can't express (e.g. `needsReply: true` → `draftReply` must be text), checked only by Zod. |
| `server/src/prompts/triage.v1.js` | Prompt v1: role, task, rules and allowed values; the email goes in `<email>` tags and is treated as data. No examples (zero-shot). |
| `server/src/services/llm.service.js` | The only file that talks to the LLM (`openai` package, any OpenAI-compatible endpoint). The package itself retries network errors and 429 rate limits. |
| `server/src/services/triage.service.js` | Prompt → LLM → parse → validate → retry with feedback. Returns `{ ok, data }` or `{ ok: false, error }`, plus every failed attempt. |
| `server/data/sample-emails.js` | Six made-up emails, including one with a prompt-injection attempt. |
| `server/scripts/triage-samples.js` | Runs the samples and prints each result, its retries and a summary table. |
| `server/scripts/demo-retry.js` | Breaks the output **on purpose** with a real model (a sabotaged prompt) and shows Zod + retry fixing it. |
| `server/tests/` | Vitest tests with a **fake LLM** (free, no network): each one breaks one thing in the schema or the retry flow. |

## Run it

```bash
cd server
npm install
cp .env.example .env      # then add your free Groq key, or switch to Ollama
npm run triage:samples    # all six samples
npm run triage:samples -- s6   # one email by id
npm run demo:retry        # watch a broken answer get caught and fixed
npm test                  # 21 tests, no API key needed
```

## What Milestone 1 showed (2026-12-17)

- **Groq `qwen/qwen3.8-27b` with `strict: true`:** correct category and priority on all six samples
  (~0.5–3 s each) and it **ignored the injected "SYSTEM NOTE"** in `s6`. But about 1 run in 6, Groq
  answered `400 Failed to generate JSON` (it rejected the model's own broken attempt,
  e.g. `{categoryjob Alert"}}`). Running the same email again worked. **→ Milestone 2: retry.**
- With `strict: false` Groq failed every time on this model, so strict mode stays on.
- **Ollama `llama3.2:3b`:** valid JSON in ~40 s, but on `s6` it **obeyed the prompt injection**
  and returned `job_alert` / `low`. The JSON was valid, so Zod can't catch a *wrong meaning*,
  only a wrong *shape*. **→ Milestones 5–6: an eval set to measure this, and a better prompt.**

## What Milestone 2 showed (2026-12-17)

- **Retry fixes Groq's random rejections.** In three runs of the six samples, 1–3 emails per run needed a 2nd
  attempt, and every email ended valid within 3 tries (when the rate limit allowed).
- **Zod catches what the schema can't.** `npm run demo:retry` tells the model "always set draftReply to null".
  JSON Schema allows null, so Groq accepts it; Zod's rule rejects it; the feedback message makes attempt 2 correct.
- **Retries cost tokens:** the demo used ~1,800 tokens instead of ~800. (Answers that Groq rejects
  don't report usage, so the real cost is a bit higher than the number shown.)
- **Groq free-tier limit:** about **1,000 output tokens per minute** for `qwen/qwen3.8-27b` (hidden thinking
  tokens count). Running the samples twice in a row hit `429`. The `openai` package now retries up to 5 times
  using Groq's "try again in Xs" hint; real throttling comes with bulk mode (Milestone 8).

## Progress

- [x] **Milestone 1:** prompt v1 + JSON-schema output on made-up sample emails
- [x] **Milestone 2:** Zod validation + retry (break the schema on purpose)
- [ ] Milestone 3: Express `POST /api/triage` + MongoDB + tests
- [ ] Milestone 4: Gmail import, read-only (`gmail.readonly`), local only: Ollama + local MongoDB, token gitignored
- [ ] Milestone 5: eval set of 20 labelled made-up emails + eval script; score v1
- [ ] Milestone 6: prompt v2 (few-shot) beats v1; prompt versioning
- [ ] Milestone 7: React dashboard sorted by priority (job tracker)
- [ ] Milestone 8: bulk mode
- [ ] Milestone 9: eval in CI (GitHub Actions) + deploy a demo with made-up emails only

## Stack (all ₹0)

Node 20, `openai` npm package (against Groq or Ollama), Zod 4, Vitest. Coming later: Express 5, Mongoose 9,
React 19 + Vite + Tailwind v4, Supertest; Vercel + Render + MongoDB Atlas M0.
