# InboxIQ: AI triage for a job-search inbox

When you apply for jobs every day, your inbox fills up with "we received your application" auto-replies,
job alerts, rejections and, hidden among them, the emails that matter: a recruiter asking for a call,
an interview slot to confirm, a coding test that expires on Sunday.

InboxIQ reads each email and returns **validated JSON**: category, priority, sentiment, company, role,
deadline, a one-line summary, action items and a draft reply. A dashboard sorted by priority (coming in
Milestone 6) turns that into a job tracker. **It never sends anything itself:** you read the draft and decide.

Project 2 of my AI-engineering roadmap (Phase 2: prompt engineering and structured outputs).

## Privacy rule

- The repo and all tests use **made-up emails only** (`example.com` addresses, fictional companies).
- Cloud free tiers (Groq) are used **only with those made-up emails**.
- Real emails are processed only with **local Ollama**, so they never leave the PC.

## How it works (Milestone 1)

```
sample email ──▶ prompt v1 (rules + email inside <email> XML tags)
             ──▶ LLM with response_format: json_schema (schema generated from Zod)
             ──▶ JSON.parse ──▶ Zod safeParse ──▶ result  (or a clear error)
```

| File | What it does |
|---|---|
| `server/src/schemas/triage.schema.js` | The Zod schema: the single source of truth. `z.toJSONSchema()` turns it into the JSON Schema sent to the model. |
| `server/src/prompts/triage.v1.js` | Prompt v1: role, task, rules and allowed values; the email goes in `<email>` tags and is treated as data. No examples (zero-shot). |
| `server/src/services/llm.service.js` | The only file that talks to the LLM (`openai` package, any OpenAI-compatible endpoint). |
| `server/src/services/triage.service.js` | Prompt → LLM → parse → validate. Returns `{ ok, data }` or `{ ok: false, error, raw }`. |
| `server/data/sample-emails.js` | Six made-up emails, including one with a prompt-injection attempt. |
| `server/scripts/triage-samples.js` | Runs the samples and prints each result and a summary table. |

## Run it

```bash
cd server
npm install
cp .env.example .env      # then add your free Groq key, or switch to Ollama
npm run triage:samples    # all six samples
npm run triage:samples -- s6   # one email by id
```

## What Milestone 1 showed (2026-12-17)

- **Groq `qwen/qwen3.8-27b` with `strict: true`:** correct category and priority on all six samples
  (~0.5–3 s each) and it **ignored the injected "SYSTEM NOTE"** in `s6`. But about 1 run in 6, Groq
  answered `400 Failed to generate JSON` (it rejected the model's own broken attempt,
  e.g. `{categoryjob Alert"}}`). Running the same email again worked. **→ Milestone 2: retry.**
- With `strict: false` Groq failed every time on this model, so strict mode stays on.
- **Ollama `llama3.2:3b`:** valid JSON in ~40 s, but on `s6` it **obeyed the prompt injection**
  and returned `job_alert` / `low`. The JSON was valid, so Zod can't catch a *wrong meaning*,
  only a wrong *shape*. **→ Milestones 4–5: an eval set to measure this, and a better prompt.**

## Progress

- [x] **Milestone 1:** prompt v1 + JSON-schema output on made-up sample emails
- [ ] Milestone 2: Zod validation + retry (break the schema on purpose)
- [ ] Milestone 3: Express `POST /api/triage` + MongoDB + tests
- [ ] Milestone 4: eval set of 20 labelled emails + eval script; score v1
- [ ] Milestone 5: prompt v2 (few-shot) beats v1; prompt versioning
- [ ] Milestone 6: React dashboard sorted by priority (job tracker)
- [ ] Milestone 7: bulk mode
- [ ] Milestone 8: eval in CI (GitHub Actions) + deploy

## Stack (all ₹0)

Node 20, `openai` npm package (against Groq or Ollama), Zod 4. Coming later: Express 5, Mongoose 9,
React 19 + Vite + Tailwind v4, Vitest + Supertest; Vercel + Render + MongoDB Atlas M0.
