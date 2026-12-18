// Entry point: load config, connect to the database, start listening.
// Run with: npm run dev

import { env } from "./config/env.js";
import { connectDB } from "./db.js";
import { app } from "./app.js";

try {
  await connectDB(env.MONGODB_URI);
} catch (err) {
  console.error("❌ Could not connect to MongoDB:", err.message);
  process.exit(1);
}

app.listen(env.PORT, () => {
  console.log(`✅ InboxIQ API running on http://localhost:${env.PORT}`);
  console.log(`   Model: ${env.LLM_MODEL} via ${env.LLM_BASE_URL}`);
});
