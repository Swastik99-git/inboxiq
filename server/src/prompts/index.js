// Every prompt version, by name. Old versions stay here forever, so any
// result in the database or an eval report can be traced to the exact prompt.

import * as v1 from "./triage.v1.js";
import * as v2 from "./triage.v2.js";
import * as v3 from "./triage.v3.js";
import * as v4 from "./triage.v4.js";

export const prompts = { v1, v2, v3, v4 };
// v4 chosen on 2026-12-20: best on the local model (14/20 vs v1 11/20 on the eval set).
export const DEFAULT_PROMPT = "v4";

export function getPrompt(version = DEFAULT_PROMPT) {
  const prompt = prompts[version];
  if (!prompt) throw new Error(`Unknown prompt version "${version}". Known: ${Object.keys(prompts).join(", ")}`);
  return prompt;
}
