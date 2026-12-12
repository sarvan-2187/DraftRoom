import { NextRequest, NextResponse } from "next/server";
import { ask, getChoice, providerStates, resolveProvider, setChoice, PROVIDERS, type Choice, type Provider } from "@/lib/ai";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

async function snapshot(fresh = false) {
  const [states, choice] = await Promise.all([providerStates(fresh), getChoice()]);
  return { choice, active: await resolveProvider().catch(() => null), providers: states, selfHosted: !process.env.VERCEL };
}

export async function GET(req: NextRequest) {
  try { return NextResponse.json(await snapshot(req.nextUrl.searchParams.has("refresh"))); } catch (e) { return fail(e); }
}

/** { choice } saves the provider; { test: provider } sends a one-line prompt through it. */
export async function POST(req: NextRequest) {
  try {
    const b = (await req.json()) as { choice?: Choice; test?: Provider };
    if (b.test) {
      if (!PROVIDERS.includes(b.test)) return fail("Unknown provider.", 400);
      const started = Date.now();
      const reply = await ask("You are a connectivity check. Reply with exactly: OK", "Reply with OK.", 20, b.test);
      return NextResponse.json({ ok: /\bOK\b/i.test(reply), reply: reply.slice(0, 200), ms: Date.now() - started });
    }
    if (!b.choice) return fail("Send choice or test.", 400);
    await setChoice(b.choice);
    return NextResponse.json(await snapshot());
  } catch (e) { return fail(e); }
}
