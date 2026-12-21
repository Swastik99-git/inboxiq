// The public demo's helpers. DEMO_MODE is switched on for this file only.

import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { readFileSync } from "node:fs";

vi.stubEnv("DEMO_MODE", "true");
vi.stubEnv("BULK_MAX", "5");
const { app } = await import("../src/app.js"); // env.js reads the stubbed values

const A = "55555555-5555-4555-8555-555555555555";
const as = (clientId) => ({ "X-Client-Id": clientId });
const samples = JSON.parse(readFileSync(new URL("../data/demo-triages.json", import.meta.url), "utf8"));

beforeAll(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  await mongoose.connection.dropDatabase();
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  vi.unstubAllEnvs();
});

describe("demo mode", () => {
  it("GET /api/config tells the dashboard it is a demo (no client id needed)", async () => {
    const res = await request(app).get("/api/config");
    expect(res.body).toEqual({ demoMode: true, bulkMax: 5 });
  });

  it("POST /api/demo/seed fills an empty list with the made-up samples, newest first", async () => {
    const res = await request(app).post("/api/demo/seed").set(as(A));
    expect(res.status).toBe(201);
    expect(res.body.inserted).toBe(samples.length);

    const list = (await request(app).get("/api/triage").set(as(A))).body.items;
    expect(list).toHaveLength(samples.length);
    expect(list.every((i) => i.source === "demo")).toBe(true);
    expect(list[0].result.priority).toBe("urgent");
    // createdAt is spread out (not all "now"), so the dashboard shows natural times.
    expect(new Set(list.map((i) => i.createdAt)).size).toBe(samples.length);
  });

  it("does not seed a list that already has emails", async () => {
    const res = await request(app).post("/api/demo/seed").set(as(A));
    expect(res.status).toBe(409);
  });

  it("bulk uses the demo's smaller BULK_MAX", async () => {
    const emails = Array.from({ length: 6 }, (_, i) => ({ body: `Made-up email ${i}` }));
    const res = await request(app).post("/api/triage/bulk").set(as(A)).send({ emails });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toMatch(/At most 5/);
  });

  it("the sample data only uses reserved example domains", () => {
    for (const s of samples) expect(s.email.from).toMatch(/@([a-z0-9-]+\.)*example\.(com|org|net)$/);
  });
});
