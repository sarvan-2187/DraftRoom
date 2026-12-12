import { NextRequest, NextResponse } from "next/server";
import { mutate } from "@/lib/store";
import { fail } from "@/lib/http";
import { MAX_CHARS, len, hasPlaceholder } from "@/lib/types";

export const dynamic = "force-dynamic";
type Ctx = { params: { id: string } };

export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    const b = (await req.json()) as { text?: string; scheduledAt?: string | null; status?: "draft" | "approved" };
    const post = await mutate("update post", (db) => {
      const p = db.posts.find((x) => x.id === params.id);
      if (!p) throw Object.assign(new Error("Not found"), { code: 404 });
      if (p.status === "published" || p.status === "publishing") throw Object.assign(new Error("Already published."), { code: 409 });
      if (b.text !== undefined) {
        const t = b.text.trim();
        if (!t || len(t) > MAX_CHARS) throw Object.assign(new Error(`Text must be 1-${MAX_CHARS} chars.`), { code: 400 });
        p.text = t;
      }
      if (b.scheduledAt !== undefined) {
        const d = b.scheduledAt ? new Date(b.scheduledAt) : null;
        if (d && isNaN(+d)) throw Object.assign(new Error("Invalid schedule time."), { code: 400 });
        p.scheduledAt = d ? d.toISOString() : null;
      }
      if (b.status) {
        if (b.status === "approved" && !p.scheduledAt) throw Object.assign(new Error("Pick a time before approving."), { code: 400 });
        if (b.status === "approved" && hasPlaceholder(p.text)) throw Object.assign(new Error("Fill in the {{placeholders}} / [add: …] markers before approving."), { code: 400 });
        p.status = b.status;
        p.error = undefined;
      } else if (p.status === "failed") { p.status = "draft"; p.error = undefined; }
      p.updatedAt = new Date().toISOString();
      return p;
    });
    return NextResponse.json(post);
  } catch (e) { return fail(e, (e as { code?: number }).code ?? 500); }
}

export async function DELETE(_: NextRequest, { params }: Ctx) {
  try {
    await mutate("delete post", (db) => { db.posts = db.posts.filter((x) => x.id !== params.id); });
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e); }
}
