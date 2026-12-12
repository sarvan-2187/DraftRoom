import { ask } from "./ai";

/** Text generation through whichever provider Setup selects (API key or a CLI login). */
export async function askClaude(system: string, user: string, maxTokens = 1500): Promise<string> {
  return ask(system, user, maxTokens);
}

/** Models sometimes wrap JSON in fences or prose; pull out the first object. */
export function parseJson<T>(raw: string): T {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) throw Object.assign(new Error("The model did not return JSON. Try again."), { code: 502 });
  try { return JSON.parse(m[0]) as T; } catch { throw Object.assign(new Error("The model returned malformed JSON. Try again."), { code: 502 }); }
}
