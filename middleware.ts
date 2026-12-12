import { NextRequest, NextResponse } from "next/server";

// Brute-force throttle for the password: 10 wrong attempts per IP per 15 minutes, then 429.
// In-memory and per instance, which is enough to make guessing impractical for a single-user tool.
const fails = new Map<string, { n: number; t: number }>();
const WINDOW = 15 * 60_000, MAX_FAILS = 10;
const ipOf = (req: NextRequest) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";

// Fail closed: this app can post to a real LinkedIn account, so production needs a password.
export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (path === "/api/health" || path.startsWith("/api/cron/")) return NextResponse.next(); // cron is guarded by CRON_SECRET in the route

  const password = process.env.APP_PASSWORD;
  if (!password) {
    if (process.env.NODE_ENV === "production") {
      return new NextResponse("APP_PASSWORD is not set. Set it and restart.", { status: 503 });
    }
    return NextResponse.next();
  }

  const ip = ipOf(req), now = Date.now();
  const rec = fails.get(ip);
  if (rec && now - rec.t < WINDOW && rec.n >= MAX_FAILS) {
    return new NextResponse("Too many failed attempts. Try again later.", { status: 429, headers: { "Retry-After": "900" } });
  }

  const header = req.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    const decoded = atob(header.slice(6));
    const given = decoded.slice(decoded.indexOf(":") + 1);
    if (given.length === password.length && [...given].reduce((d, c, i) => d | (c.charCodeAt(0) ^ password.charCodeAt(i)), 0) === 0) {
      fails.delete(ip);
      return NextResponse.next();
    }
    if (fails.size > 2000) fails.clear();
    fails.set(ip, { n: rec && now - rec.t < WINDOW ? rec.n + 1 : 1, t: rec && now - rec.t < WINDOW ? rec.t : now });
  }
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="LinkedIn OS", charset="UTF-8"' },
  });
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
