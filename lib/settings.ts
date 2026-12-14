// Install-wide settings (AI engine choice, tour state): one row per key, value stored as JSON.
import { db } from "./db";
import type { Settings } from "./types";

export async function getSettings(): Promise<Settings> {
  const q = await db();
  const out: Record<string, unknown> = {};
  for (const r of await q.query<{ key: string; value: string }>("select key, value from setting")) {
    if (r.key === "legacyImport") continue; // bookkeeping for the one-time import, not a user setting
    out[r.key] = JSON.parse(r.value);
  }
  return out as Settings;
}

export async function setSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  const q = await db();
  await q.query(
    "insert into setting (key, value) values ($1, $2) on conflict (key) do update set value = excluded.value",
    [key, JSON.stringify(value ?? null)],
  );
}
