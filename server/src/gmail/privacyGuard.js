// Privacy rule, enforced in code instead of trusted to memory:
// real emails may ONLY go to a model and a database running on this PC.

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/** True if a URL (http://..., mongodb://...) points at this computer. */
export function isLocalUrl(url) {
  try {
    return LOCAL_HOSTS.has(new URL(url).hostname);
  } catch {
    return false;
  }
}

/** Returns a list of problems; empty means it is safe to import real emails. */
export function checkRealEmailPrivacy({ LLM_BASE_URL, MONGODB_URI }) {
  const problems = [];
  if (!isLocalUrl(LLM_BASE_URL)) {
    problems.push(`LLM_BASE_URL must be a local model (Ollama, http://localhost:11434/v1), not ${new URL(LLM_BASE_URL).hostname}. Real emails never go to a cloud AI.`);
  }
  if (!isLocalUrl(MONGODB_URI)) {
    problems.push("MONGODB_URI must be your local MongoDB (mongodb://127.0.0.1:27017/...), not Atlas. Real emails are stored only on this PC.");
  }
  return problems;
}
