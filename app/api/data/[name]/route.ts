import { NextRequest, NextResponse } from "next/server";
import { getJson, mutateJson } from "@/lib/store";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";
const ALLOWED = new Set(["ideas", "swipe", "metrics"]);
type Ctx = { params: { name: string } };

export async function GET(_: NextRequest, { params }: Ctx) {
  if (!ALLOWED.has(params.name)) return fail("Unknown collection.", 404);
  try { return NextResponse.json(await getJson(`${params.name}.json`, { items: [] })); } catch (e) { return fail(e); }
}

export async function PUT(req: NextRequest, { params }: Ctx) {
  if (!ALLOWED.has(params.name)) return fail("Unknown collection.", 404);
  try {
    const raw = await req.text();
    if (raw.length > 1_000_000) return fail("Too large.", 413);
    const { items } = JSON.parse(raw) as { items?: unknown };
    if (!Array.isArray(items)) return fail("items must be an array.", 400);
    await mutateJson(`${params.name}.json`, { items: [] as unknown[] }, `update ${params.name}`, (db) => { db.items = items; });
    return NextResponse.json({ items });
  } catch (e) { return fail(e); }
}
