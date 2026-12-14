import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { putAsset } from "@/lib/carousel";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

const MAX = 6 * 1024 * 1024;

/** Recognise the picture from its first bytes rather than trusting the Content-Type header. */
function kind(b: Buffer): "jpg" | "png" | "webp" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "webp";
  return null;
}

/** Store one carousel picture; the URL is its content hash, so uploading the same picture twice is free. */
export async function POST(req: NextRequest) {
  try {
    const len = Number(req.headers.get("content-length") ?? 0);
    if (len > MAX) return fail("Picture is too large (6 MB max).", 413);
    const data = Buffer.from(await req.arrayBuffer());
    if (data.length > MAX) return fail("Picture is too large (6 MB max).", 413);
    const k = kind(data);
    if (!k) return fail("Use a JPG, PNG or WebP picture.", 415);
    const name = `${createHash("sha256").update(data).digest("hex")}.${k}`;
    await putAsset(name, data);
    return NextResponse.json({ url: `/api/studio/asset/${name}` });
  } catch (e) { return fail(e); }
}
