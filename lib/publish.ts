import { claimPost, finishPost } from "./posts";
import { publishToLinkedIn } from "./linkedin";

/** Claim -> publish -> record. The 'publishing' claim is saved first so a crash can never double-post. */
export async function publishPost(id: string, opts: { dueBy?: Date } = {}): Promise<{ ok: boolean; url?: string; error?: string }> {
  const claim = await claimPost(id, opts);
  if ("skipped" in claim) return { ok: false, error: `${claim.skipped} Skipped.` };
  if ("blocked" in claim) return { ok: false, error: "Contains unfilled placeholders; not published." };
  try {
    const { urn, url } = await publishToLinkedIn(claim.text);
    await finishPost(id, { ok: true, urn, url });
    return { ok: true, url };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await finishPost(id, { ok: false, error });
    return { ok: false, error };
  }
}
