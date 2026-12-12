import { mutate } from "./store";
import { publishToLinkedIn } from "./linkedin";
import { hasPlaceholder } from "./types";

/** Claim -> publish -> record. The 'publishing' claim is saved first so a crash can never double-post. */
export async function publishPost(id: string): Promise<{ ok: boolean; url?: string; error?: string }> {
  const text = await mutate("claim post", (db) => {
    const p = db.posts.find((x) => x.id === id);
    if (!p) throw new Error("Not found");
    if (p.status !== "approved" && p.status !== "draft" && p.status !== "failed") throw new Error(`Cannot publish a ${p.status} post.`);
    if (hasPlaceholder(p.text)) { p.status = "failed"; p.error = "Contains unfilled {{placeholders}} / [add: …] markers."; return null; }
    p.status = "publishing";
    return p.text;
  });
  if (text === null) return { ok: false, error: "Contains unfilled placeholders; not published." };
  try {
    const { urn, url } = await publishToLinkedIn(text);
    await mutate("mark published", (db) => {
      const p = db.posts.find((x) => x.id === id)!;
      Object.assign(p, { status: "published", urn, url, publishedAt: new Date().toISOString(), error: undefined });
    });
    return { ok: true, url };
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    await mutate("mark failed", (db) => {
      const p = db.posts.find((x) => x.id === id)!;
      Object.assign(p, { status: "failed", error });
    });
    return { ok: false, error };
  }
}
