// Builds the Express app (routes + middleware) WITHOUT starting it.
// Keeping this separate from index.js lets tests import the app.

import express from "express";
import helmet from "helmet";
import cors from "cors";
import { env } from "./config/env.js";
import { triageRouter } from "./routes/triage.routes.js";
import { bulkRouter } from "./routes/bulk.routes.js";
import { configRouter, demoRouter } from "./routes/demo.routes.js";
import { requireClientId } from "./middleware/clientId.js";
import { apiLimiter, triageLimiter, bulkLimiter } from "./middleware/rateLimit.js";
import { errorHandler } from "./middleware/errorHandler.js";

export const app = express();

// On Render, requests arrive through a proxy. This makes req.ip the real
// visitor's IP (needed for rate limiting) instead of the proxy's.
app.set("trust proxy", 1);

app.use(helmet()); // safe default security headers
app.use(cors({ origin: env.CLIENT_ORIGIN })); // only our frontend may call us from a browser
// Parse JSON bodies; reject huge ones. Bulk requests carry up to 20 emails, so they get more room.
// (The first parser that runs wins: the general one skips a body that is already parsed.)
app.use("/api/triage/bulk", express.json({ limit: "600kb" }));
app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/api", apiLimiter);
app.use("/api/config", configRouter);
app.use("/api/demo", demoRouter);
app.post("/api/triage", triageLimiter); // stricter: each call costs AI tokens
app.post("/api/triage/bulk", bulkLimiter);

app.use("/api/triage/bulk", requireClientId, bulkRouter); // before /api/triage, which has a /:id route
app.use("/api/triage", requireClientId, triageRouter);

// 404: runs only if no route above answered the request.
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

app.use(errorHandler); // must be LAST, after all routes
