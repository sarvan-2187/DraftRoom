import { NextRequest, NextResponse } from "next/server";
import { pollMedia } from "@/lib/replicate";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  if (!/^[a-z0-9]{8,40}$/i.test(params.id)) return fail("Bad id.", 400);
  try { return NextResponse.json(await pollMedia(params.id)); }
  catch (e) { return fail(e, (e as { code?: number }).code ?? 500); }
}
