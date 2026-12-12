// Self-hosted scheduler. Vercel has Cron; a container does not, so a minute-by-minute tick
// publishes approved posts whose time has come. Off on Vercel, in dev, or with DISABLE_SCHEDULER=1.
import { publishDue } from "./lib/due";

const g = globalThis as { __liScheduler?: boolean };

if (!process.env.VERCEL && process.env.NODE_ENV === "production" && process.env.DISABLE_SCHEDULER !== "1" && !g.__liScheduler) {
  g.__liScheduler = true;
  let running = false;
  const tick = async () => {
    if (running) return; // never overlap runs: a slow LinkedIn call must not trigger a second publish
    running = true;
    try {
      const r = await publishDue();
      if (r.due) console.log(`[scheduler] ${r.due} due, ${r.results.filter((x) => x.ok).length} published`);
    } catch (e) { console.error("[scheduler]", e instanceof Error ? e.message : e); }
    finally { running = false; }
  };
  setInterval(tick, 60_000).unref();
  console.log("[scheduler] running every 60s");
}
