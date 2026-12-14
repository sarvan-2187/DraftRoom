import { NextRequest, NextResponse } from "next/server";
import { getDeck, saveDeck, type SavedDeck } from "@/lib/carousel";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

/** The carousel being edited in Studio, kept in the database so it follows the user between browsers. */
// Pictures are stored as separate files; a deck this big still has pictures inlined, which we refuse.
const MAX = 1_500_000;
const ASSET_REF = /\/api\/studio\/asset\/([a-f0-9]{64}\.(?:jpg|png|webp))/g;

export async function GET() {
  try { return NextResponse.json({ ...(await getDeck()), remote: false }); }
  catch (e) { return fail(e); }
}

export async function PUT(req: NextRequest) {
  try {
    const raw = await req.text();
    if (raw.length > MAX) return fail("This carousel is too big to save. Remove a picture or two.", 413);
    const body = JSON.parse(raw) as Partial<SavedDeck>;
    if (raw.includes("\"data:image/")) return fail("Upload pictures before saving the deck.", 400);
    const next: SavedDeck = {
      deck: body.deck ?? null,
      caption: typeof body.caption === "string" ? body.caption : "",
      brief: typeof body.brief === "string" ? body.brief : "",
      updatedAt: new Date().toISOString(),
    };
    await saveDeck(next, new Set([...raw.matchAll(ASSET_REF)].map((m) => m[1])));
    return NextResponse.json({ updatedAt: next.updatedAt });
  } catch (e) { return fail(e); }
}
