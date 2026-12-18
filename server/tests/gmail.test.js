// Gmail import tests with MADE-UP Gmail API messages and a fake AI.
// No real mailbox, no Google account, no network.

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import mongoose from "mongoose";
import { parseGmailMessage, htmlToText, cleanBody, findPart } from "../src/gmail/parse.js";
import { checkRealEmailPrivacy, isLocalUrl } from "../src/gmail/privacyGuard.js";
import { importGmail, buildQuery } from "../src/gmail/import.service.js";
import { Triage } from "../src/models/Triage.js";
import { validTriage } from "./helpers.js";

const b64 = (text) => Buffer.from(text, "utf8").toString("base64url");
const headers = (from, subject) => [
  { name: "From", value: from },
  { name: "subject", value: subject }, // lower-case on purpose: header names are case-insensitive
];

// A typical real-world shape: multipart/mixed → (multipart/alternative → plain + html) + a PDF attachment.
const multipartMessage = {
  id: "msg-1",
  internalDate: "1765000000000",
  snippet: "Hi, we'd like to invite you...",
  payload: {
    mimeType: "multipart/mixed",
    headers: headers("Neha <neha@brightloop.example.com>", "Interview invite"),
    parts: [
      {
        mimeType: "multipart/alternative",
        parts: [
          { mimeType: "text/plain", body: { data: b64("Hi,\r\n\r\n\r\n\r\nWe'd like to invite you. Café ☕ at 5?") } },
          { mimeType: "text/html", body: { data: b64("<p>HTML version</p>") } },
        ],
      },
      { mimeType: "application/pdf", filename: "jd.pdf", body: { attachmentId: "att-1" } },
    ],
  },
};

describe("parseGmailMessage", () => {
  it("reads headers, prefers text/plain, decodes UTF-8 and tidies blank lines", () => {
    const email = parseGmailMessage(multipartMessage);
    expect(email).toMatchObject({
      gmailId: "msg-1",
      from: "Neha <neha@brightloop.example.com>",
      subject: "Interview invite",
      body: "Hi,\n\nWe'd like to invite you. Café ☕ at 5?",
    });
    expect(email.date.toISOString()).toBe(new Date(1765000000000).toISOString());
  });

  it("falls back to HTML (as text) when there is no plain-text part", () => {
    const message = {
      id: "msg-2",
      payload: {
        mimeType: "text/html",
        headers: headers("a@example.com", "Alert"),
        body: { data: b64("<style>p{color:red}</style><p>New jobs</p><p>React &amp; Node</p>") },
      },
    };
    expect(parseGmailMessage(message).body).toBe("New jobs\nReact & Node");
  });

  it("falls back to Gmail's snippet when the email has no text at all", () => {
    const message = { id: "msg-3", snippet: "Image-only newsletter", payload: { mimeType: "image/png", headers: [] } };
    expect(parseGmailMessage(message).body).toBe("Image-only newsletter");
  });

  it("never treats an attachment as the body", () => {
    const message = { payload: { parts: [{ mimeType: "text/plain", filename: "notes.txt", body: { data: b64("attached file") } }] } };
    expect(findPart(message.payload, "text/plain")).toBeNull();
  });

  it("shortens very long emails for the small local model", () => {
    const body = cleanBody("x".repeat(7000), 6000);
    expect(body).toHaveLength(6000 + "\n[...email shortened by InboxIQ]".length);
    expect(body.endsWith("[...email shortened by InboxIQ]")).toBe(true);
  });

  it("htmlToText turns <br> into new lines and drops scripts", () => {
    expect(htmlToText("a<br>b<script>alert(1)</script>")).toBe("a\nb");
  });
});

describe("privacy guard", () => {
  it("knows which URLs are on this PC", () => {
    expect(isLocalUrl("http://localhost:11434/v1")).toBe(true);
    expect(isLocalUrl("mongodb://127.0.0.1:27017/inboxiq")).toBe(true);
    expect(isLocalUrl("https://api.groq.com/openai/v1")).toBe(false);
    expect(isLocalUrl("mongodb+srv://user:pw@cluster0.example.mongodb.net/x")).toBe(false);
    expect(isLocalUrl("not a url")).toBe(false);
  });

  it("allows Ollama + local MongoDB", () => {
    expect(checkRealEmailPrivacy({ LLM_BASE_URL: "http://localhost:11434/v1", MONGODB_URI: "mongodb://127.0.0.1:27017/inboxiq" })).toEqual([]);
  });

  it("blocks a cloud AI and Atlas, and says why", () => {
    const problems = checkRealEmailPrivacy({
      LLM_BASE_URL: "https://api.groq.com/openai/v1",
      MONGODB_URI: "mongodb+srv://user:pw@cluster0.example.mongodb.net/inboxiq",
    });
    expect(problems).toHaveLength(2);
    expect(problems[0]).toMatch(/api\.groq\.com/);
    expect(problems[1]).toMatch(/not Atlas/);
    expect(problems.join(" ")).not.toMatch(/pw/); // never print the database password
  });
});

describe("buildQuery", () => {
  it("searches the inbox for the last N days without Promotions/Social", () => {
    expect(buildQuery({ days: 7 })).toBe("in:inbox newer_than:7d -category:promotions -category:social");
    expect(buildQuery({ days: 3, extra: "from:linkedin.com" })).toMatch(/social from:linkedin\.com$/);
  });
});

describe("importGmail", () => {
  const OWNER = "44444444-4444-4444-8444-444444444444";

  // A fake Gmail API with two messages.
  const fakeGmail = (messages) => ({
    users: {
      messages: {
        list: async ({ q, maxResults }) => ({ data: { messages: messages.slice(0, maxResults).map((m) => ({ id: m.id })) }, q }),
        get: async ({ id }) => ({ data: messages.find((m) => m.id === id) }),
      },
    },
  });
  const inbox = [
    multipartMessage,
    { id: "msg-alert", payload: { mimeType: "text/plain", headers: headers("alerts@jobs.example.com", "25 jobs"), body: { data: b64("New jobs for you") } } },
  ];

  const okTriage = (overrides) => async () => ({
    ok: true,
    data: validTriage(overrides),
    meta: { promptVersion: "v1", model: "llama3.2:3b", attempts: 1, ms: 40000, usage: { total_tokens: 700 } },
  });

  beforeAll(async () => {
    await mongoose.connect(process.env.MONGODB_URI);
    await Triage.syncIndexes(); // make sure the unique (clientId, gmailId) index exists
  });
  beforeEach(async () => {
    await Triage.deleteMany({ clientId: OWNER });
  });
  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it("triages and saves each message with source 'gmail'", async () => {
    const progress = [];
    const stats = await importGmail(
      { gmail: fakeGmail(inbox), triage: okTriage(), Triage },
      { clientId: OWNER, query: "q", max: 10, onProgress: (p) => progress.push(p.status) }
    );

    expect(stats).toEqual({ found: 2, imported: 2, skipped: 0, failed: 0 });
    expect(progress).toEqual(["imported", "imported"]);
    const saved = await Triage.findOne({ clientId: OWNER, gmailId: "msg-1" }).lean();
    expect(saved).toMatchObject({ source: "gmail", priorityRank: 0, meta: { model: "llama3.2:3b", totalTokens: 700 } });
    expect(saved.email.subject).toBe("Interview invite");
    expect(saved.email.date).toBeInstanceOf(Date);
  });

  it("skips messages it already imported (no second AI call)", async () => {
    const deps = { gmail: fakeGmail(inbox), Triage };
    await importGmail({ ...deps, triage: okTriage() }, { clientId: OWNER, query: "q", max: 10 });

    let aiCalls = 0;
    const countingTriage = async (...a) => (aiCalls++, okTriage()(...a));
    const stats = await importGmail({ ...deps, triage: countingTriage }, { clientId: OWNER, query: "q", max: 10 });

    expect(stats).toEqual({ found: 2, imported: 0, skipped: 2, failed: 0 });
    expect(aiCalls).toBe(0);
  });

  it("keeps going when one email fails, and saves nothing for it", async () => {
    let call = 0;
    const flaky = async () => (++call === 1 ? { ok: false, error: "gave up after 3 attempts" } : okTriage()());
    const stats = await importGmail({ gmail: fakeGmail(inbox), triage: flaky, Triage }, { clientId: OWNER, query: "q", max: 10 });

    expect(stats).toEqual({ found: 2, imported: 1, skipped: 0, failed: 1 });
    expect(await Triage.countDocuments({ clientId: OWNER })).toBe(1);
  });

  it("survives a thrown error (e.g. Ollama not running) and reports it", async () => {
    const down = async () => {
      throw new Error("connect ECONNREFUSED 127.0.0.1:11434");
    };
    const progress = [];
    const stats = await importGmail(
      { gmail: fakeGmail(inbox), triage: down, Triage },
      { clientId: OWNER, query: "q", max: 10, onProgress: (p) => progress.push(p) }
    );
    expect(stats.failed).toBe(2);
    expect(progress[0].error).toMatch(/ECONNREFUSED/);
  });

  it("pasted emails (no gmailId) are not affected by that rule", async () => {
    const pasted = { clientId: OWNER, email: { body: "x" }, result: validTriage(), priorityRank: 0 };
    await Triage.create(pasted);
    await expect(Triage.create(pasted)).resolves.toBeTruthy();
  });

  it("the database itself refuses the same Gmail message twice", async () => {
    const doc = {
      clientId: OWNER,
      source: "gmail",
      gmailId: "dup",
      email: { body: "x" },
      result: validTriage(),
      priorityRank: 0,
    };
    await Triage.create(doc);
    await expect(Triage.create(doc)).rejects.toThrow(/duplicate key/);
  });
});
