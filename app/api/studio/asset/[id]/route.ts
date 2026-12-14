import { NextResponse } from "next/server";
import { getAsset, isAssetName } from "@/lib/carousel";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

const TYPE = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    if (!isAssetName(params.id)) return fail("Not found.", 404);
    const data = await getAsset(params.id);
    if (!data) return fail("Not found.", 404);
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": TYPE[params.id.split(".").pop() as keyof typeof TYPE],
        // The name is the content hash, so it can be cached for good; private because it is behind the password.
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) { return fail(e); }
}
