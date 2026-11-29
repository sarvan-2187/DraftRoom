import { getJson } from "./store";
import type { Voice } from "./types";

export const EMPTY_VOICE: Voice = { samples: [], profile: "" };

/** Voice notes injected into every generation prompt. */
export async function voicePrompt(): Promise<string> {
  try {
    const v = await getJson<Voice>("voice.json", EMPTY_VOICE);
    const examples = v.samples.slice(0, 6).map((s, i) => `--- Example ${i + 1} ---\n${s.slice(0, 1500)}`).join("\n");
    return [v.profile && `Voice profile:\n${v.profile}`, examples && `Real posts by the author (match their rhythm and word choice, do not copy lines):\n${examples}`]
      .filter(Boolean).join("\n\n");
  } catch { return ""; }
}
