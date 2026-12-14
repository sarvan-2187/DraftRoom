import { NextRequest, NextResponse } from "next/server";
import { createPost, listPosts } from "@/lib/posts";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try { return NextResponse.json(await listPosts()); } catch (e) { return fail(e); }
}

export async function POST(req: NextRequest) {
  try {
    const b = (await req.json()) as { text?: string; scheduledAt?: string | null; approve?: boolean };
    return NextResponse.json(await createPost(b), { status: 201 });
  } catch (e) { return fail(e); }
}
