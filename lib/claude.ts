export async function askClaude(system: string, user: string, maxTokens = 1500): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw Object.assign(new Error("ANTHROPIC_API_KEY is not set."), { code: 503 });
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: maxTokens, system, messages: [{ role: "user", content: user }],
    }),
  });
  if (!res.ok) throw Object.assign(new Error(`Claude API error (${res.status}): ${(await res.text()).slice(0, 200)}`), { code: 502 });
  const data = (await res.json()) as { content: { type: string; text?: string }[] };
  return data.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
}

/** Models sometimes wrap JSON in fences or prose; pull out the first object. */
export function parseJson<T>(raw: string): T {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) throw Object.assign(new Error("Claude did not return JSON. Try again."), { code: 502 });
  return JSON.parse(m[0]) as T;
}
