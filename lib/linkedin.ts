import { MAX_CHARS, len } from "./types";

const API_VERSION = process.env.LINKEDIN_VERSION || "202610";

// Characters LinkedIn's "little text" format treats as syntax; unescaped they truncate a post.
const RESERVED = /[|{}@\[\]()<>\\*_~]|#(?!\w)|(?<=\S)#/g;
export const escapeLittleText = (t: string) => t.replace(RESERVED, (m) => "\\" + m);

async function personUrn(token: string): Promise<string> {
  if (process.env.LINKEDIN_PERSON_URN) return process.env.LINKEDIN_PERSON_URN;
  const res = await fetch("https://api.linkedin.com/v2/userinfo", {
    headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
  });
  if (!res.ok) throw new Error(`LinkedIn token rejected (${res.status}). Re-authorize and update LINKEDIN_ACCESS_TOKEN.`);
  const me = (await res.json()) as { sub: string };
  return `urn:li:person:${me.sub}`;
}

export async function linkedinStatus(): Promise<{ ok: boolean; name?: string; error?: string }> {
  const token = process.env.LINKEDIN_ACCESS_TOKEN;
  if (!token) return { ok: false, error: "LINKEDIN_ACCESS_TOKEN not set" };
  const res = await fetch("https://api.linkedin.com/v2/userinfo", {
    headers: { Authorization: `Bearer ${token}` }, cache: "no-store",
  });
  if (!res.ok) return { ok: false, error: `Token rejected (${res.status}); likely expired` };
  return { ok: true, name: ((await res.json()) as { name?: string }).name };
}

export async function publishToLinkedIn(text: string): Promise<{ urn: string; url: string }> {
  const token = process.env.LINKEDIN_ACCESS_TOKEN;
  if (!token) throw new Error("LINKEDIN_ACCESS_TOKEN is not set.");
  if (!text.trim()) throw new Error("Post is empty.");
  if (len(text) > MAX_CHARS) throw new Error(`Post is ${len(text)} chars; limit is ${MAX_CHARS}.`);

  const res = await fetch("https://api.linkedin.com/rest/posts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "LinkedIn-Version": API_VERSION,
      "X-Restli-Protocol-Version": "2.0.0",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      author: await personUrn(token),
      commentary: escapeLittleText(text),
      visibility: "PUBLIC",
      distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
      lifecycleState: "PUBLISHED",
      isReshareDisabledByAuthor: false,
    }),
  });
  if (!res.ok) throw new Error(`LinkedIn publish failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  const urn = res.headers.get("x-restli-id") ?? "";
  if (!/^urn:li:(share|ugcPost):\d+$/.test(urn)) {
    throw new Error("LinkedIn accepted the post but returned no URN. Check your profile before retrying.");
  }
  return { urn, url: `https://www.linkedin.com/feed/update/${urn}/` };
}
