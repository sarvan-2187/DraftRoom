import { NextRequest, NextResponse } from "next/server";
import { publishPost } from "@/lib/publish";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function POST(_: NextRequest, { params }: { params: { id: string } }) {
  try {
    const r = await publishPost(params.id);
    return NextResponse.json(r, { status: r.ok ? 200 : 502 });
  } catch (e) { return fail(e); }
}
