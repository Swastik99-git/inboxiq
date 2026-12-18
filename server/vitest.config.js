import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Tests get their OWN settings and never call a real AI:
    // the LLM is replaced by a fake function, so tests are free, fast and predictable.
    env: {
      NODE_ENV: "test",
      MONGODB_URI: "mongodb://127.0.0.1:27017/inboxiq-test", // separate DB, wiped after the run
      LLM_BASE_URL: "http://127.0.0.1:9/v1",
      LLM_API_KEY: "test",
      LLM_MODEL: "test-model",
    },
    fileParallelism: false, // test files may share the test database: run them one at a time
  },
});
