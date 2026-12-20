// Bulk mode through the real API + test MongoDB, with a FAKE AI.

import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { validTriage, rawAnswer } from "./helpers.js";

vi.mock("../src/services/llm.service.js", async (importOriginal) => ({
  ...(await importOriginal()),
  completeJson: vi.fn(),
}));

const { app } = await import("../src/app.js");
const { completeJson } = await import("../src/services/llm.service.js");
const { BulkJob } = await import("../src/models/BulkJob.js");
const { Triage } = await import("../src/models/Triage.js");
const { markInterruptedJobs } = await import("../src/services/bulk.service.js");

const A = "33333333-3333-4333-8333-333333333333";
const B = "44444444-4444-4444-8444-444444444444";
const as = (clientId) => ({ "X-Client-Id": clientId });
const emails = (n) => Array.from({ length: n }, (_, i) => ({ from: `hr${i}@acme.example.com`, subject: `Email ${i + 1}`, body: `Made-up email number ${i + 1}.` }));

/** Polls the job until it is no longer running (like the dashboard does). */
async function waitForJob(id, clientId = A) {
  let job;
  await vi.waitFor(
    async () => {
      job = (await request(app).get(`/api/triage/bulk/${id}`).set(as(clientId))).body;
      if (job.status === "running") throw new Error("still running");
    },
    { timeout: 5000, interval: 20 }
  );
  return job;
}

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await mongoose.connection.dropDatabase();
});

beforeEach(async () => {
  completeJson.mockReset();
  await BulkJob.deleteMany({});
  await Triage.deleteMany({});
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe("POST /api/triage/bulk", () => {
  it("answers 202 at once, then triages every email in the background", async () => {
    completeJson.mockResolvedValue(rawAnswer(validTriage({ priority: "high", category: "recruiter_outreach" })));

    const res = await request(app).post("/api/triage/bulk").set(as(A)).send({ emails: emails(3) });
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ status: "running", total: 3 });
    expect(res.body.items.map((i) => i.subject)).toEqual(["Email 1", "Email 2", "Email 3"]);

    const job = await waitForJob(res.body._id);
    expect(job).toMatchObject({ status: "finished", counts: { done: 3, failed: 0, skipped: 0 } });
    expect(job.items.every((i) => i.status === "done" && i.priority === "high" && i.triageId)).toBe(true);
    expect(job.stats).toMatchObject({ calls: 3, totalTokens: 450 });

    // The results are normal triages: they show up in the dashboard list.
    const list = await request(app).get("/api/triage").set(as(A));
    expect(list.body.items).toHaveLength(3);
  });

  it("one email the AI can't handle fails alone; the rest are saved", async () => {
    // Email 2 gets 3 broken answers in a row (concurrency 2 → calls interleave, so decide by email text).
    completeJson.mockImplementation(async ({ messages }) =>
      messages.some((m) => m.role === "user" && m.content.includes("number 2.")) ? rawAnswer("not json") : rawAnswer(validTriage())
    );

    const res = await request(app).post("/api/triage/bulk").set(as(A)).send({ emails: emails(3) });
    const job = await waitForJob(res.body._id);

    expect(job.counts).toEqual({ done: 2, failed: 1, skipped: 0 });
    expect(job.items[1]).toMatchObject({ status: "failed", triageId: null });
    expect(job.items[1].error).toMatch(/after 3 attempts/);
    expect(await Triage.countDocuments({ clientId: A })).toBe(2);
  });

  it("stops and skips the rest when the provider's daily quota is used up", async () => {
    const exhausted = { remainingRequests: 0, resetRequestsMs: 5 * 3_600_000, remainingTokens: 8000, resetTokensMs: 0 };
    completeJson.mockResolvedValue(rawAnswer(validTriage(), { rateLimit: exhausted }));

    const res = await request(app).post("/api/triage/bulk").set(as(A)).send({ emails: emails(4) });
    const job = await waitForJob(res.body._id);

    // The first call(s) go out before any headers are known (1 or 2, depending on timing
    // with 2 workers). After the first answer says "0 requests left today", the rest are skipped.
    expect(job.counts.failed).toBe(0);
    expect(job.counts.done).toBeGreaterThanOrEqual(1);
    expect(job.counts.done + job.counts.skipped).toBe(4);
    expect(job.items[3]).toMatchObject({ status: "skipped" });
    expect(job.items[3].error).toMatch(/daily request limit/);
  });

  it.each([
    ["no emails", { emails: [] }, /at least one/],
    ["21 emails", { emails: emails(21) }, /At most 20/],
    ["an empty email body", { emails: [{ body: "  " }] }, /Paste/],
    ["no emails field", {}, /emails/],
  ])("400 for %s", async (_, body, message) => {
    const res = await request(app).post("/api/triage/bulk").set(as(A)).send(body);
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toMatch(message);
    expect(await BulkJob.countDocuments()).toBe(0);
  });

  it("accepts 20 long emails (bigger body limit than single triage)", async () => {
    completeJson.mockResolvedValue(rawAnswer(validTriage()));
    const big = Array.from({ length: 20 }, (_, i) => ({ subject: `Long ${i}`, body: "x".repeat(15_000) }));
    const res = await request(app).post("/api/triage/bulk").set(as(A)).send({ emails: big });
    expect(res.status).toBe(202);
    await waitForJob(res.body._id);
  });

  it("409 while this browser already has a job running", async () => {
    let release;
    completeJson.mockImplementation(() => new Promise((r) => (release = () => r(rawAnswer(validTriage())))));

    const first = await request(app).post("/api/triage/bulk").set(as(A)).send({ emails: emails(1) });
    expect(first.status).toBe(202);
    const second = await request(app).post("/api/triage/bulk").set(as(A)).send({ emails: emails(1) });
    expect(second.status).toBe(409);

    // Another browser is not blocked.
    completeJson.mockImplementation(async () => rawAnswer(validTriage()));
    const other = await request(app).post("/api/triage/bulk").set(as(B)).send({ emails: emails(1) });
    expect(other.status).toBe(202);

    await vi.waitFor(() => expect(release).toBeTypeOf("function"));
    release();
    await waitForJob(first.body._id);
    await waitForJob(other.body._id, B);
  });
});

describe("GET /api/triage/bulk/:jobId", () => {
  it("404 for another browser's job and for nonsense ids", async () => {
    completeJson.mockResolvedValue(rawAnswer(validTriage()));
    const res = await request(app).post("/api/triage/bulk").set(as(A)).send({ emails: emails(1) });
    await waitForJob(res.body._id);

    expect((await request(app).get(`/api/triage/bulk/${res.body._id}`).set(as(B))).status).toBe(404);
    expect((await request(app).get("/api/triage/bulk/not-an-id").set(as(A))).status).toBe(404);
  });

  it("needs a client id", async () => {
    expect((await request(app).get("/api/triage/bulk/abc")).status).toBe(400);
  });
});

describe("markInterruptedJobs (server restart)", () => {
  it("marks jobs left 'running' as interrupted", async () => {
    await BulkJob.create({ clientId: A, total: 2, items: [{ index: 0 }, { index: 1 }] });
    await BulkJob.create({ clientId: A, total: 1, items: [{ index: 0 }], status: "finished" });

    expect(await markInterruptedJobs()).toBe(1);
    expect(await BulkJob.countDocuments({ status: "interrupted" })).toBe(1);
    expect(await BulkJob.countDocuments({ status: "finished" })).toBe(1);
  });
});
