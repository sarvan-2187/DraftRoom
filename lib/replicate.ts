// Image and video generation through Replicate's HTTP API. Anthropic models do not generate
// images or video, so this needs its own key. Models are env vars because catalogs change.
const API = "https://api.replicate.com/v1";

export type Kind = "image" | "video";

export function modelFor(kind: Kind): string {
  return (kind === "image"
    ? process.env.REPLICATE_IMAGE_MODEL || "black-forest-labs/flux-schnell"
    : process.env.REPLICATE_VIDEO_MODEL || "minimax/video-01");
}

function extraInput(kind: Kind): Record<string, unknown> {
  try { return JSON.parse((kind === "image" ? process.env.REPLICATE_IMAGE_INPUT : process.env.REPLICATE_VIDEO_INPUT) || "{}"); }
  catch { throw new Error(`REPLICATE_${kind.toUpperCase()}_INPUT is not valid JSON.`); }
}

function headers() {
  const t = process.env.REPLICATE_API_TOKEN;
  if (!t) throw Object.assign(new Error("REPLICATE_API_TOKEN is not set."), { code: 503 });
  return { Authorization: `Bearer ${t}`, "Content-Type": "application/json" };
}

export async function startMedia(kind: Kind, prompt: string, aspect?: string): Promise<string> {
  const input = { prompt, ...(kind === "image" && aspect ? { aspect_ratio: aspect } : {}), ...extraInput(kind) };
  const res = await fetch(`${API}/models/${modelFor(kind)}/predictions`, { method: "POST", headers: headers(), body: JSON.stringify({ input }) });
  if (!res.ok) throw Object.assign(new Error(`Replicate error (${res.status}): ${(await res.text()).slice(0, 300)}`), { code: 502 });
  return ((await res.json()) as { id: string }).id;
}

export async function pollMedia(id: string): Promise<{ status: string; output?: string; error?: string }> {
  const res = await fetch(`${API}/predictions/${id}`, { headers: headers(), cache: "no-store" });
  if (!res.ok) throw Object.assign(new Error(`Replicate error (${res.status})`), { code: 502 });
  const p = (await res.json()) as { status: string; output?: string | string[]; error?: string };
  const out = Array.isArray(p.output) ? p.output[0] : p.output;
  return { status: p.status, output: p.status === "succeeded" ? out : undefined, error: p.error ?? undefined };
}
