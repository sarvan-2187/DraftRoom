import { NextRequest, NextResponse } from "next/server";
import { getDb, getJson, mutateJson } from "@/lib/store";
import { resolveProvider } from "@/lib/ai";
import { linkedinStatus } from "@/lib/linkedin";
import { EMPTY_VOICE } from "@/lib/voice";
import { fail } from "@/lib/http";
import type { Voice } from "@/lib/types";

export const dynamic = "force-dynamic";

interface Settings { tourDone?: boolean }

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
      getJson<Settings>("settings.json", {}).catch(() => ({} as Settings)),
      resolveProvider().catch(() => null),
      getJson<Voice>("voice.json", EMPTY_VOICE).catch(() => EMPTY_VOICE),
      getDb().catch(() => ({ posts: [] })),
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
    await mutateJson<Settings, void>("settings.json", {}, "tour state", (s) => { s.tourDone = !!b.dismissed; });
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e); }
}
