import { NextResponse } from "next/server";
import { linkedinStatus } from "@/lib/linkedin";
import { resolveProvider } from "@/lib/ai";

export const dynamic = "force-dynamic";

export async function GET() {
  const [li, ai] = await Promise.all([linkedinStatus(), resolveProvider().catch(() => null)]);
  const e = process.env;
  return NextResponse.json({
    password: !!e.APP_PASSWORD, cron: !!e.CRON_SECRET,
    storage: e.GITHUB_TOKEN && e.GITHUB_REPO ? "github" : e.VERCEL ? "missing" : "local-file",
    linkedin: li, claude: !!ai, ai, media: !!e.REPLICATE_API_TOKEN,
  });
}
