// Builds the Express app (routes + middleware) WITHOUT starting it.
// Keeping this separate from index.js lets tests import the app.

import express from "express";
import helmet from "helmet";
import cors from "cors";
import { env } from "./config/env.js";
import { triageRouter } from "./routes/triage.routes.js";
import { requireClientId } from "./middleware/clientId.js";
import { apiLimiter, triageLimiter } from "./middleware/rateLimit.js";
import { errorHandler } from "./middleware/errorHandler.js";

export const app = express();

// On Render, requests arrive through a proxy. This makes req.ip the real
// visitor's IP (needed for rate limiting) instead of the proxy's.
app.set("trust proxy", 1);

app.use(helmet()); // safe default security headers
app.use(cors({ origin: env.CLIENT_ORIGIN })); // only our frontend may call us from a browser
app.use(express.json({ limit: "100kb" })); // parse JSON bodies; reject huge ones

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/api", apiLimiter);
app.post("/api/triage", triageLimiter); // stricter: each call costs AI tokens

app.use("/api/triage", requireClientId, triageRouter);

// 404: runs only if no route above answered the request.
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

app.use(errorHandler); // must be LAST, after all routes
