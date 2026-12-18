// Every prompt version, by name. Old versions stay here forever, so any
// result in the database or an eval report can be traced to the exact prompt.

import * as v1 from "./triage.v1.js";

export const prompts = { v1 };
export const DEFAULT_PROMPT = "v1";

export function getPrompt(version = DEFAULT_PROMPT) {
  const prompt = prompts[version];
  if (!prompt) throw new Error(`Unknown prompt version "${version}". Known: ${Object.keys(prompts).join(", ")}`);
  return prompt;
}
