import { NextRequest, NextResponse } from "next/server";
import { getSettings, setSetting } from "@/lib/settings";
import { listPosts } from "@/lib/posts";
import { resolveProvider } from "@/lib/ai";
import { linkedinStatus } from "@/lib/linkedin";
import { EMPTY_VOICE, getVoice } from "@/lib/voice";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

// The tour polls while it is open; don't ask LinkedIn every time.
let li: { at: number; ok: boolean } | null = null;
async function linkedinOk() {
  if (li && Date.now() - li.at < 60_000) return li.ok;
  const ok = !!(await linkedinStatus().catch(() => ({ ok: false }))).ok;
  li = { at: Date.now(), ok };
  return ok;
}

/** First-run tour: which steps are already done, measured from real data, and whether it was dismissed. */
export async function GET() {
  try {
    const [s, ai, voice, db, linkedin] = await Promise.all([
      getSettings().catch(() => ({} as { tourDone?: boolean })),
      resolveProvider().catch(() => null),
      getVoice().catch(() => EMPTY_VOICE),
      listPosts().then((posts) => ({ posts })).catch(() => ({ posts: [] as Awaited<ReturnType<typeof listPosts>> })),
      linkedinOk(),
    ]);
    return NextResponse.json({
      dismissed: !!s.tourDone,
      steps: {
        engine: !!ai,
        voice: voice.samples.length >= 3,
        draft: db.posts.length > 0,
        schedule: db.posts.some((p) => p.status !== "draft" && !!p.scheduledAt),
        linkedin,
      },
    });
  } catch (e) { return fail(e); }
}

/** { dismissed: true } hides the tour; false brings it back (Replay tour in Setup). */
export async function POST(req: NextRequest) {
  try {
    const b = (await req.json()) as { dismissed?: boolean };
    await setSetting("tourDone", !!b.dismissed);
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e); }
}
