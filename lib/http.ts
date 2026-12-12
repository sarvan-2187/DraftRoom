import { NextResponse } from "next/server";

/** Errors may carry an HTTP status in `code` (see lib/ai.ts); an explicit status wins. */
export const fail = (e: unknown, status?: number) => {
  const c = (e as { code?: unknown })?.code;
  const s = status ?? (typeof c === "number" && c >= 400 && c < 600 ? c : 500);
  return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: s });
};
