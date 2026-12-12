import { NextRequest, NextResponse } from "next/server";
import { startMedia, type Kind } from "@/lib/replicate";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const b = (await req.json()) as { kind?: Kind; prompt?: string; aspect?: string };
    if (b.kind !== "image" && b.kind !== "video") return fail("kind must be image or video.", 400);
    if (!b.prompt?.trim()) return fail("Describe what to generate.", 400);
    const id = await startMedia(b.kind, b.prompt.trim().slice(0, 2000), b.aspect);
    return NextResponse.json({ id });
  } catch (e) { return fail(e, (e as { code?: number }).code ?? 500); }
}
