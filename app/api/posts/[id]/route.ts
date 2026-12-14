import { NextRequest, NextResponse } from "next/server";
import { deletePost, updatePost } from "@/lib/posts";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";
type Ctx = { params: { id: string } };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const b = (await req.json()) as { text?: string; scheduledAt?: string | null; status?: "draft" | "approved" };
    return NextResponse.json(await updatePost(params.id, b));
  } catch (e) { return fail(e); }
}

export async function DELETE(_: NextRequest, { params }: Ctx) {
  try {
    await deletePost(params.id);
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e); }
}
