// Shared test data. All made up.

export const sampleEmail = {
  from: "neha@brightloop.example.com",
  subject: "Interview slot",
  body: "Please reply with your availability for Thursday.",
};

/** A triage result that passes every rule. Tests copy it and break one thing. */
export function validTriage(overrides = {}) {
  return {
    category: "interview_invite",
    priority: "urgent",
    sentiment: "positive",
    company: "BrightLoop Labs",
    role: "Junior MERN Developer",
    deadline: "tomorrow 6 pm",
    summary: "BrightLoop wants your interview availability for Thursday.",
    actionItems: ["Reply with your available times"],
    needsReply: true,
    draftReply: "Hi Neha,\n\nThank you! I am free at [your available times].\n\n[Your name]",
    ...overrides,
  };
}

/** What completeJson() returns, for a given answer. */
export function rawAnswer(answer, extra = {}) {
  return {
    text: typeof answer === "string" ? answer : JSON.stringify(answer),
    finishReason: "stop",
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
    model: "fake-model",
    ...extra,
  };
}

/** The error Groq throws when it rejects a broken answer (same shape as the openai package's error). */
export function groqSchemaRejection() {
  const err = new Error("400 Failed to generate JSON. Please adjust your prompt.");
  err.status = 400;
  err.error = { code: "json_validate_failed", failed_generation: '{categoryjob Alert"}}' };
  return err;
}

/** A fake LLM that gives these answers in order (an Error in the list is thrown). */
export function fakeLlm(...answers) {
  const calls = [];
  const complete = async (request) => {
    calls.push(structuredClone(request));
    const next = answers[calls.length - 1];
    if (next instanceof Error) throw next;
    return next;
  };
  return { complete, calls };
}
