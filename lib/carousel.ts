// The carousel open in Studio and its pictures. Picture names are content hashes, so a picture never changes.
import { db, defaultClientId } from "./db";

export interface SavedDeck { deck: unknown; caption: string; brief: string; updatedAt?: string }

const ASSET_NAME = /^[a-f0-9]{64}\.(jpg|png|webp)$/;
export const isAssetName = (n: string) => ASSET_NAME.test(n);

// A picture is uploaded just before the deck that uses it is saved; an older save landing in
// between must not drop it, so clean-up only touches pictures older than this.
const PRUNE_GRACE_MS = 10 * 60_000;

export async function getDeck(): Promise<SavedDeck> {
  const q = await db();
  const [row] = await q.query<{ deck: string | null; caption: string; brief: string; updated_at: string | null }>(
    "select deck, caption, brief, updated_at from carousel_deck where client_id = $1",
    [await defaultClientId(q)],
  );
  if (!row) return { deck: null, caption: "", brief: "" };
  const out: SavedDeck = { deck: row.deck === null ? null : JSON.parse(row.deck), caption: row.caption, brief: row.brief };
  if (row.updated_at) out.updatedAt = row.updated_at;
  return out;
}

/** Saves the deck and drops pictures that no longer appear in it, in one transaction. */
export async function saveDeck(next: SavedDeck, keep: Set<string>): Promise<void> {
  const q = await db();
  const client = await defaultClientId(q);
  await q.tx(async (t) => {
    await t.query(
      `insert into carousel_deck (client_id, deck, caption, brief, updated_at) values ($1, $2, $3, $4, $5)
       on conflict (client_id) do update set deck = excluded.deck, caption = excluded.caption, brief = excluded.brief, updated_at = excluded.updated_at`,
      [client, next.deck == null ? null : JSON.stringify(next.deck), next.caption, next.brief, next.updatedAt ?? null],
    );
    const names = [...keep].filter(isAssetName);
    const cutoff = new Date(Date.now() - PRUNE_GRACE_MS).toISOString();
    const notIn = names.length ? ` and name not in (${names.map((_, i) => `$${i + 2}`).join(", ")})` : "";
    await t.query(`delete from asset where created_at < $1${notIn}`, [cutoff, ...names]);
  });
}

export async function putAsset(name: string, data: Buffer): Promise<void> {
  if (!isAssetName(name)) throw new Error("Bad asset name");
  const q = await db();
  await q.query("insert into asset (name, bytes, created_at) values ($1, $2, $3) on conflict (name) do nothing", [name, data, new Date().toISOString()]);
}

export async function getAsset(name: string): Promise<Buffer | null> {
  if (!isAssetName(name)) return null;
  const q = await db();
  const [row] = await q.query<{ bytes: Buffer }>("select bytes from asset where name = $1", [name]);
  return row ? row.bytes : null;
}
