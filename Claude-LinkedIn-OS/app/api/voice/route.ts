import { NextRequest, NextResponse } from "next/server";
import { getJson, mutateJson } from "@/lib/store";
import { EMPTY_VOICE } from "@/lib/voice";
import { fail } from "@/lib/http";
import type { Voice } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try { return NextResponse.json(await getJson<Voice>("voice.json", EMPTY_VOICE)); } catch (e) { return fail(e); }
}

export async function PUT(req: NextRequest) {
  try {
    const b = (await req.json()) as { samples?: string[]; profile?: string };
    const samples = (b.samples ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 40);
    const v = await mutateJson<Voice, Voice>("voice.json", EMPTY_VOICE, "update voice", (db) => {
      db.samples = samples;
      if (b.profile !== undefined) db.profile = b.profile.slice(0, 4000);
      return db;
    });
    return NextResponse.json(v);
  } catch (e) { return fail(e); }
}
