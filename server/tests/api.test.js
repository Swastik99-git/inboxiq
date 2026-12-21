// API tests: real Express app + real (test) MongoDB, FAKE AI.
// supertest sends HTTP requests to the app without opening a port.

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import OpenAI from "openai";
import { validTriage, rawAnswer, groqSchemaRejection } from "./helpers.js";

// Replace ONLY completeJson (the network call) with a fake. Everything else is real:
// prompt building, Zod validation, the retry loop, Mongoose, the routes.
vi.mock("../src/services/llm.service.js", async (importOriginal) => ({
  ...(await importOriginal()),
  completeJson: vi.fn(),
}));

const { app } = await import("../src/app.js");
const { DEFAULT_PROMPT } = await import("../src/prompts/index.js");
const { completeJson } = await import("../src/services/llm.service.js");

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const as = (clientId) => ({ "X-Client-Id": clientId });

const email = { from: "neha@brightloop.example.com", subject: "Interview slot", body: "Please share your availability." };

// Make the fake AI answer with this triage for the next request.
const aiAnswers = (...answers) => {
  for (const a of answers) {
    if (a instanceof Error) completeJson.mockRejectedValueOnce(a);
    else completeJson.mockResolvedValueOnce(rawAnswer(a));
  }
};

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await mongoose.connection.dropDatabase(); // start clean
});

beforeEach(() => {
  completeJson.mockReset();
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe("basics", () => {
  it("GET /api/health → 200", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });

  it("unknown route → JSON 404", async () => {
    const res = await request(app).get("/api/nothing-here");
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("Route not found: GET /api/nothing-here");
  });

  it("sets security headers (helmet)", async () => {
    const res = await request(app).get("/api/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("requires an X-Client-Id header", async () => {
    const res = await request(app).get("/api/triage");
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/X-Client-Id/);
  });
});

describe("POST /api/triage", () => {
  it("triages, saves and returns 201", async () => {
    aiAnswers(validTriage());
    const res = await request(app).post("/api/triage").set(as(A)).send(email);

    expect(res.status).toBe(201);
    expect(res.body.result.category).toBe("interview_invite");
    expect(res.body.priorityRank).toBe(0); // urgent
    expect(res.body.email.subject).toBe("Interview slot");
    expect(res.body.meta).toMatchObject({ promptVersion: DEFAULT_PROMPT, attempts: 1, model: "fake-model", totalTokens: 150 });
    expect(res.body.clientId).toBe(A);
  });

  it("retries a broken AI answer and still saves a valid one", async () => {
    aiAnswers(groqSchemaRejection(), validTriage({ priority: "high" }));
    const res = await request(app).post("/api/triage").set(as(A)).send(email);

    expect(res.status).toBe(201);
    expect(res.body.meta.attempts).toBe(2);
    expect(completeJson).toHaveBeenCalledTimes(2);
  });

  it("returns 502 and saves NOTHING when the AI fails 3 times", async () => {
    const before = await mongoose.connection.collection("triages").countDocuments();
    aiAnswers({ category: "nonsense" }, { category: "nonsense" }, { category: "nonsense" });
    const res = await request(app).post("/api/triage").set(as(A)).send(email);

    expect(res.status).toBe(502);
    expect(res.body.error).toMatch(/after 3 attempts/);
    expect(await mongoose.connection.collection("triages").countDocuments()).toBe(before);
  });

  it("rejects an empty body with 400 and never calls the AI", async () => {
    const res = await request(app).post("/api/triage").set(as(A)).send({ subject: "hi", body: "   " });

    expect(res.status).toBe(400);
    expect(res.body.details[0]).toMatchObject({ field: "body", message: "Paste the email text" });
    expect(completeJson).not.toHaveBeenCalled();
  });

  it("rejects a missing body with the same friendly message", async () => {
    const res = await request(app).post("/api/triage").set(as(A)).send({ subject: "hi" });
    expect(res.status).toBe(400);
    expect(res.body.details[0]).toMatchObject({ field: "body", message: "Paste the email text" });
  });

  it("rejects a huge email with 400", async () => {
    const res = await request(app).post("/api/triage").set(as(A)).send({ body: "x".repeat(20_001) });
    expect(res.status).toBe(400);
    expect(completeJson).not.toHaveBeenCalled();
  });

  it("explains when the AI server can't be reached (503)", async () => {
    aiAnswers(new OpenAI.APIConnectionError({ message: "connect ECONNREFUSED" }));
    const res = await request(app).post("/api/triage").set(as(A)).send(email);

    expect(res.status).toBe(503);
    expect(res.body.error).toMatch(/unreachable/);
  });
});

describe("GET /api/triage (the dashboard list)", () => {
  beforeAll(async () => {
    await mongoose.connection.collection("triages").deleteMany({});
    // Created in a "wrong" order on purpose: the API must sort by importance.
    const make = async (priority, category, subject) => {
      const t = validTriage({ priority, category });
      if (category === "job_alert") Object.assign(t, { needsReply: false, draftReply: null });
      aiAnswers(t);
      const res = await request(app).post("/api/triage").set(as(A)).send({ ...email, subject });
      expect(res.status).toBe(201); // fail loudly here, not later in a confusing place
    };
    await make("low", "job_alert", "alert");
    await make("urgent", "interview_invite", "interview");
    await make("medium", "other", "misc");
    await make("high", "recruiter_outreach", "recruiter");
  });

  it("lists most important first (urgent → high → medium → low)", async () => {
    const res = await request(app).get("/api/triage").set(as(A));
    expect(res.status).toBe(200);
    expect(res.body.items.map((t) => t.result.priority)).toEqual(["urgent", "high", "medium", "low"]);
  });

  it("leaves out the full email body in the list", async () => {
    const res = await request(app).get("/api/triage").set(as(A));
    expect(res.body.items[0].email.body).toBeUndefined();
    expect(res.body.items[0].email.subject).toBe("interview");
  });

  it("filters by category", async () => {
    const res = await request(app).get("/api/triage?category=job_alert").set(as(A));
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0].email.subject).toBe("alert");
  });

  it("rejects an unknown category with 400", async () => {
    const res = await request(app).get("/api/triage?category=billing").set(as(A));
    expect(res.status).toBe(400);
  });

  it("shows another browser none of these emails", async () => {
    const res = await request(app).get("/api/triage").set(as(B));
    expect(res.body.items).toEqual([]);
  });
});

describe("PATCH /api/triage/:id (job tracker)", () => {
  let id;
  beforeAll(async () => {
    await mongoose.connection.collection("triages").deleteMany({});
    aiAnswers(validTriage());
    const res = await request(app).post("/api/triage").set(as(A)).send(email);
    expect(res.status).toBe(201);
    expect(res.body.status).toBe("open"); // new entries start open
    id = res.body._id;
  });

  it("marks an entry done, which hides it from the default (open) list", async () => {
    const res = await request(app).patch(`/api/triage/${id}`).set(as(A)).send({ status: "done" });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("done");

    expect((await request(app).get("/api/triage").set(as(A))).body.items).toHaveLength(0);
    expect((await request(app).get("/api/triage?status=done").set(as(A))).body.items).toHaveLength(1);
    expect((await request(app).get("/api/triage?status=all").set(as(A))).body.items).toHaveLength(1);
  });

  it("can reopen it", async () => {
    const res = await request(app).patch(`/api/triage/${id}`).set(as(A)).send({ status: "open" });
    expect(res.body.status).toBe("open");
  });

  it("refuses to change anything except status", async () => {
    const res = await request(app).patch(`/api/triage/${id}`).set(as(A)).send({ status: "done", clientId: B });
    expect(res.status).toBe(400);
    const res2 = await request(app).patch(`/api/triage/${id}`).set(as(A)).send({ result: { priority: "low" } });
    expect(res2.status).toBe(400);
  });

  it("refuses an unknown status", async () => {
    const res = await request(app).patch(`/api/triage/${id}`).set(as(A)).send({ status: "archived" });
    expect(res.status).toBe(400);
  });

  it("another browser can't change it", async () => {
    const res = await request(app).patch(`/api/triage/${id}`).set(as(B)).send({ status: "done" });
    expect(res.status).toBe(404);
  });
});

describe("GET and DELETE /api/triage/:id", () => {
  let id;
  beforeAll(async () => {
    aiAnswers(validTriage());
    const res = await request(app).post("/api/triage").set(as(A)).send(email);
    expect(res.status).toBe(201);
    id = res.body._id;
  });

  it("returns one entry with the full email body", async () => {
    const res = await request(app).get(`/api/triage/${id}`).set(as(A));
    expect(res.status).toBe(200);
    expect(res.body.email.body).toBe(email.body);
  });

  it("gives 404 for another browser's entry (no peeking)", async () => {
    const res = await request(app).get(`/api/triage/${id}`).set(as(B));
    expect(res.status).toBe(404);
  });

  it("gives 404 for an invalid id", async () => {
    const res = await request(app).get("/api/triage/not-an-id").set(as(A));
    expect(res.status).toBe(404);
  });

  it("another browser can't delete it", async () => {
    const res = await request(app).delete(`/api/triage/${id}`).set(as(B));
    expect(res.status).toBe(404);
  });

  it("deletes it (204), then it's gone (404)", async () => {
    expect((await request(app).delete(`/api/triage/${id}`).set(as(A))).status).toBe(204);
    expect((await request(app).get(`/api/triage/${id}`).set(as(A))).status).toBe(404);
  });
});

describe("demo routes when DEMO_MODE is off (your own PC)", () => {
  it("GET /api/config says demoMode false", async () => {
    const res = await request(app).get("/api/config");
    expect(res.body).toEqual({ demoMode: false, bulkMax: 20 });
  });

  it("POST /api/demo/seed → 404", async () => {
    const res = await request(app).post("/api/demo/seed").set(as(A));
    expect(res.status).toBe(404);
  });
});
