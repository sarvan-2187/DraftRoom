import { NextRequest, NextResponse } from "next/server";
import { getVoice, updateVoice } from "@/lib/voice";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try { return NextResponse.json(await getVoice()); } catch (e) { return fail(e); }
}

export async function PUT(req: NextRequest) {
  try {
    const b = (await req.json()) as { samples?: string[]; profile?: string };
    const samples = (b.samples ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 40);
    const v = await updateVoice((db) => {
      db.samples = samples;
      if (b.profile !== undefined) db.profile = b.profile.slice(0, 4000);
    });
    return NextResponse.json(v);
  } catch (e) { return fail(e); }
}
