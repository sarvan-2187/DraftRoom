import { NextResponse } from "next/server";
import { linkedinStatus } from "@/lib/linkedin";

export const dynamic = "force-dynamic";

export async function GET() {
  const li = await linkedinStatus();
  const e = process.env;
  return NextResponse.json({
    password: !!e.APP_PASSWORD, cron: !!e.CRON_SECRET,
    storage: e.GITHUB_TOKEN && e.GITHUB_REPO ? "github" : e.VERCEL ? "missing" : "local-file",
    linkedin: li, claude: !!e.ANTHROPIC_API_KEY, media: !!e.REPLICATE_API_TOKEN,
  });
}
