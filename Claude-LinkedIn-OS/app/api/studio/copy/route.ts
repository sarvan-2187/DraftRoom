import { NextRequest, NextResponse } from "next/server";
import { askClaude, parseJson } from "@/lib/claude";
import { voicePrompt } from "@/lib/voice";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CAROUSEL = (n: number) => `You write LinkedIn carousel (document post) copy. Return ONLY JSON:
{"slides":[{"title":"","body":""}],"caption":""}
Exactly ${n} slides. Slide 1 is the cover: a hook title under 12 words, body is a one-line subtitle. Slides 2-${n - 1} each make ONE point: title under 8 words, body under 30 words, concrete, no filler. Slide ${n} is the closer: a single call to action.
"caption" is the LinkedIn post text that accompanies the carousel, under 600 characters, plain text, in the author's voice.
Use only facts the author gave you. No em dashes, no "unlock", "game-changer", "delve".`;

const PAMPHLET = `You write print pamphlet copy. Return ONLY JSON:
{"title":"","tagline":"","panels":[{"heading":"","body":"","bullets":[""]}],"cta":"","imagePrompt":""}
"panels" has 3 entries for a tri-fold or 2 for a single sheet; each body under 45 words, bullets 0-4 short items. "cta" is one line with the next step. "imagePrompt" describes ONE cover image (no text in the image).
Use only facts the author gave you; never invent prices, dates, addresses or contact details. Put "[add: ...]" where a needed fact is missing.`;

export async function POST(req: NextRequest) {
  try {
    const b = (await req.json()) as { type?: string; brief?: string; slides?: number; kind?: string; layout?: string };
    if (!b.brief?.trim()) return fail("Describe what you want first.", 400);
    const voice = await voicePrompt();
    if (b.type === "carousel") {
      const n = Math.min(Math.max(b.slides ?? 8, 5), 12);
      const raw = await askClaude(CAROUSEL(n) + (voice ? `\n\n${voice}` : ""), b.brief.trim(), 2000);
      return NextResponse.json(parseJson(raw));
    }
    if (b.type === "pamphlet") {
      const raw = await askClaude(PAMPHLET, `Type: ${b.kind ?? "general"}\nLayout: ${b.layout ?? "tri-fold"}\nBrief: ${b.brief.trim()}`, 1800);
      return NextResponse.json(parseJson(raw));
    }
    return fail("Unknown type.", 400);
  } catch (e) { return fail(e, (e as { code?: number }).code ?? 500); }
}
