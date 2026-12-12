import { NextRequest, NextResponse } from "next/server";
import { fail } from "@/lib/http";
import { voicePrompt } from "@/lib/voice";
import { askClaude } from "@/lib/claude";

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
  try {
    const { idea } = (await req.json()) as { idea?: string };
    if (!idea?.trim()) return fail("Describe the idea first.", 400);
    const voice = await voicePrompt();
    const text = await askClaude(SYSTEM + (voice ? `\n\n${voice}` : ""), idea.trim(), 1200);
    return NextResponse.json({ text });
  } catch (e) { return fail(e); }
}
