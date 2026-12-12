import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/store";
import { publishPost } from "@/lib/publish";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Publishes every APPROVED post whose time has come. Drafts are never touched. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail("CRON_SECRET is not set.", 503);
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return fail("Unauthorized", 401);
  try {
    const now = Date.now();
    const due = (await getDb()).posts
      .filter((p) => p.status === "approved" && p.scheduledAt && +new Date(p.scheduledAt) <= now)
      .sort((a, b) => +new Date(a.scheduledAt!) - +new Date(b.scheduledAt!));
    const results = [];
    for (const p of due) results.push({ id: p.id, ...(await publishPost(p.id)) });
    return NextResponse.json({ checked: new Date(now).toISOString(), due: due.length, results });
  } catch (e) { return fail(e); }
}
