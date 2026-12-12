import { NextRequest, NextResponse } from "next/server";
import { fail } from "@/lib/http";
import { voicePrompt } from "@/lib/voice";

export const dynamic = "force-dynamic";

// Condensed from the vendored skills (linkedin-post-writer, li-post, linkedin-humanizer).
const SYSTEM = `You write LinkedIn posts in the author's own voice from a raw idea.
Rules:
- Line 1 is the hook, alone, under 140 characters, and must make sense without context. No "Excited to announce".
- Line 2 pays off the hook. Short paragraphs of 1-3 lines with a blank line between each.
- One specific true detail beats three generalities. Use only facts the author gave you; never invent numbers, names or results.
- 900-1300 characters. One close: a specific question OR an instruction, never both.
- Plain text only (LinkedIn does not render Markdown). No em dashes, no hashtag walls (max 3), no emoji clusters.
- Avoid AI tells: "delve", "landscape", "unlock", "game-changer", "in today's fast-paced", "it's not X, it's Y" constructions.
Return only the post text.`;

export async function POST(req: NextRequest) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return fail("ANTHROPIC_API_KEY is not set.", 503);
  try {
    const { idea } = (await req.json()) as { idea?: string };
    if (!idea?.trim()) return fail("Describe the idea first.", 400);
    const voice = await voicePrompt();
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
        max_tokens: 1200,
        system: SYSTEM + (voice ? `\n\n${voice}` : ""),
        messages: [{ role: "user", content: idea.trim() }],
      }),
    });
    if (!res.ok) return fail(`Claude API error (${res.status}): ${(await res.text()).slice(0, 200)}`, 502);
    const data = (await res.json()) as { content: { type: string; text?: string }[] };
    const text = data.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    return NextResponse.json({ text });
  } catch (e) { return fail(e); }
}
