import { NextRequest, NextResponse } from "next/server";
import { getDb, mutate } from "@/lib/store";
import { fail } from "@/lib/http";
import { MAX_CHARS, len, hasPlaceholder, type Post } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try { return NextResponse.json((await getDb()).posts); } catch (e) { return fail(e); }
}

export async function POST(req: NextRequest) {
  try {
    const b = (await req.json()) as { text?: string; scheduledAt?: string | null; approve?: boolean };
    const text = (b.text ?? "").trim();
    if (!text) return fail("Post text is required.", 400);
    if (len(text) > MAX_CHARS) return fail(`Max ${MAX_CHARS} characters.`, 400);
    if (b.approve && hasPlaceholder(text)) return fail("Fill in the {{placeholders}} / [add: …] markers before approving.", 400);
    const when = b.scheduledAt ? new Date(b.scheduledAt) : null;
    if (when && isNaN(+when)) return fail("Invalid schedule time.", 400);
    if (b.approve && !when) return fail("Pick a time before approving.", 400);
    const now = new Date().toISOString();
    const post: Post = {
      id: crypto.randomUUID(), text, createdAt: now, updatedAt: now,
      scheduledAt: when ? when.toISOString() : null,
      status: b.approve ? "approved" : "draft",
    };
    await mutate(`add ${post.status} post`, (db) => { db.posts.push(post); });
    return NextResponse.json(post, { status: 201 });
  } catch (e) { return fail(e); }
}
