import { NextResponse } from "next/server";
import { askClaude } from "@/lib/claude";
import { getVoice, updateVoice } from "@/lib/voice";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SYSTEM = `You analyse a LinkedIn author's real posts and write a voice profile another writer can follow.
Cover, in terse bullets: typical length and structure; how hooks open; sentence length and rhythm; vocabulary and words they favour or never use; point of view and tone; use of questions, lists, emoji, hashtags and formatting; how posts close; recurring topics and stories.
Quote at most 3 short phrases. Describe only what the posts show; do not flatter or invent. Under 350 words. Plain text.`;

export async function POST() {
  try {
    const v = await getVoice();
    if (v.samples.length < 2) return fail("Add at least 2 sample posts first (5-10 is better).", 400);
    const profile = await askClaude(SYSTEM, v.samples.map((s, i) => `POST ${i + 1}:\n${s.slice(0, 2500)}`).join("\n\n"), 900);
    await updateVoice((db) => { db.profile = profile; });
    return NextResponse.json({ profile });
  } catch (e) { return fail(e, (e as { code?: number }).code ?? 500); }
}
