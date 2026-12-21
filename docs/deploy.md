# Deploying the public demo (₹0)

The demo is for your **portfolio**: it only ever holds **made-up emails**.
Your real job-search inbox keeps running on your PC (Ollama + local MongoDB), exactly as before.

```
Browser ──▶ Vercel (React dashboard) ──▶ Render (Express API, DEMO_MODE) ──▶ MongoDB Atlas M0
                                                    └──────────────────────▶ Groq free tier
```

| Piece | Service | Free-tier notes |
|---|---|---|
| Database | MongoDB Atlas M0 | 512 MB. A **separate database name**: `inboxiq-demo`. |
| API | Render (free web service) | Sleeps after ~15 min idle; wakes in up to a minute. |
| Dashboard | Vercel (Hobby) | Free. |
| AI | Groq | 8,000 tokens/min and **100 requests/day**, shared by every visitor. |

You did the same steps for Pocket Assistant, so this should feel familiar.
Do them yourself in your own accounts: they involve passwords and API keys.

## 1. MongoDB Atlas

1. Use your existing free cluster (M0 allows one per project), or create one.
2. **Database Access:** add a user just for this demo (for example `inboxiq-demo`) with a strong generated password,
   role *Read and write to any database*.
3. **Network Access:** `0.0.0.0/0` (Render's free plan has no fixed IP; the strong password is what protects it).
4. **Connect → Drivers:** copy the connection string and put the database name before the `?`:
   `mongodb+srv://inboxiq-demo:<password>@cluster0.xxxxx.mongodb.net/inboxiq-demo?retryWrites=true&w=majority`

## 2. Render (the API)

1. The repo is **private**: in Render, connect GitHub and allow access to `Swastik99-git/inboxiq`.
2. **New → Blueprint**, pick the repo. Render reads [`render.yaml`](../render.yaml) and asks for 3 secrets:
   - `MONGODB_URI` = the Atlas string from step 1
   - `LLM_API_KEY` = your Groq key (console.groq.com → API Keys; a separate key for the demo is a good idea)
   - `CLIENT_ORIGIN` = leave as `http://localhost:5173` for now; you'll set it in step 4
3. When the deploy is green, open `https://<your-service>.onrender.com/api/config`.
   It should say `{"demoMode":true,"bulkMax":5}`.

## 3. Vercel (the dashboard)

1. **Add New → Project**, import `Swastik99-git/inboxiq` (allow Vercel's GitHub app to see the private repo).
2. **Root Directory:** `client`. Framework: Vite (detected).
3. **Environment Variable:** `VITE_API_URL` = your Render URL, **no `/` at the end**.
4. Deploy and copy the Vercel URL.

## 4. Connect them

1. On Render, set `CLIENT_ORIGIN` to your Vercel URL (**no `/` at the end**). Render redeploys by itself.
2. Open the Vercel URL: you should see the yellow "Public demo" banner and **Load 10 sample emails**.
3. Try one made-up email with **+ Triage**. If it fails, look at the **Render logs** first.

## What visitors can and can't do

- ✅ Load the sample emails (no AI call), paste made-up emails, bulk-triage up to 5, mark done, snooze, dark mode.
- ❌ Gmail import: it is a command-line script that only runs on your PC, and it refuses any non-local AI or database.
- Each browser sees only its own list (random client ID), so visitors don't see each other's emails.
