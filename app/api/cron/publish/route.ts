import { NextRequest, NextResponse } from "next/server";
import { publishDue } from "@/lib/due";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Vercel Cron (or any external scheduler) target. Self-hosted installs also run this in-process; see instrumentation.ts. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return fail("CRON_SECRET is not set.", 503);
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return fail("Unauthorized", 401);
  try { return NextResponse.json(await publishDue()); } catch (e) { return fail(e); }
}
