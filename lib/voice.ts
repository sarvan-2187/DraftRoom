import { db, defaultClientId } from "./db";
import type { Voice } from "./types";

export const EMPTY_VOICE: Voice = { samples: [], profile: "" };

export async function getVoice(): Promise<Voice> {
  const q = await db();
  const [row] = await q.query<{ samples: string; profile: string }>("select samples, profile from voice where client_id = $1", [await defaultClientId(q)]);
  return row ? { samples: JSON.parse(row.samples) as string[], profile: row.profile } : { ...EMPTY_VOICE, samples: [] };
}

/** Read, change and save the voice in one transaction. Returns the saved voice. */
export async function updateVoice(fn: (v: Voice) => void): Promise<Voice> {
  const q = await db();
  const client = await defaultClientId(q);
  return q.tx(async (t) => {
    const [row] = await t.query<{ samples: string; profile: string }>("select samples, profile from voice where client_id = $1", [client]);
    const v: Voice = row ? { samples: JSON.parse(row.samples) as string[], profile: row.profile } : { samples: [], profile: "" };
    fn(v);
    await t.query(
      `insert into voice (client_id, samples, profile) values ($1, $2, $3)
       on conflict (client_id) do update set samples = excluded.samples, profile = excluded.profile`,
      [client, JSON.stringify(v.samples), v.profile],
    );
    return v;
  });
}

/** Voice notes injected into every generation prompt. */
export async function voicePrompt(): Promise<string> {
  try {
    const v = await getVoice();
    const examples = v.samples.slice(0, 6).map((s, i) => `--- Example ${i + 1} ---\n${s.slice(0, 1500)}`).join("\n");
    return [v.profile && `Voice profile:\n${v.profile}`, examples && `Real posts by the author (match their rhythm and word choice, do not copy lines):\n${examples}`]
      .filter(Boolean).join("\n\n");
  } catch { return ""; }
}
