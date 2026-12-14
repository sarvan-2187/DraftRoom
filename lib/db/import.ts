// One-time move of the old JSON files into the database. All of it lands in one transaction,
// or none of it does, and the files are only moved aside after it has committed.
import type { Sql } from "./sql";
import type { LegacySource } from "../legacy-json";

export { localSource, githubSource, type LegacySource } from "../legacy-json";

const MARKER = "legacyImport";
const ASSET_REF = /\/api\/studio\/asset\/([a-f0-9]{64}\.(?:jpg|png|webp))/g;
const STATUSES = new Set(["draft", "approved", "publishing", "published", "failed"]);

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" && v ? v : null);

/** Any time the old files hold becomes ISO UTC, so the scheduler can compare it as text. */
function when(v: unknown, field: string, i: number): string | null {
  const s = str(v);
  if (s === null) return null;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) bad("posts.json", `post ${i + 1} has an unreadable ${field} "${s}"`);
  return d.toISOString();
}

function bad(name: string, reason: string): never {
  throw new Error(`Could not import ${name}: ${reason}. Your files are untouched.`);
}

async function readAll(src: LegacySource) {
  const read = async (name: string) => {
    try { return await src.read(name); }
    catch (e) { return bad(name, (e instanceof Error ? e.message : String(e)).replace(/\.$/, "")); }
  };
  const list = async (name: string, key: string) => {
    const v = await read(name);
    if (v === null) return null;
    if (!isObj(v) || !Array.isArray(v[key])) bad(name, `expected { "${key}": [...] }`);
    return v[key] as unknown[];
  };
  return {
    posts: await list("posts.json", "posts"),
    voice: await read("voice.json"),
    settings: await read("settings.json"),
    ideas: await list("ideas.json", "items"),
    swipe: await list("swipe.json", "items"),
    metrics: await list("metrics.json", "items"),
    carousel: await read("carousel.json"),
  };
}

export async function importLegacy(q: Sql, src: LegacySource): Promise<{ imported: boolean; counts: Record<string, number> }> {
  if ((await q.query("select key from setting where key = $1", [MARKER])).length) return { imported: false, counts: {} };

  const data = await readAll(src);
  const counts: Record<string, number> = {};
  const now = new Date().toISOString();

  // Every post is checked before anything is written.
  const seen = new Set<string>();
  const posts = (data.posts ?? []).map((p, i) => {
    if (!isObj(p) || !str(p.id) || typeof p.text !== "string" || !STATUSES.has(String(p.status))) bad("posts.json", `post ${i + 1} is missing an id, text or valid status`);
    const id = p.id as string;
    if (seen.has(id)) bad("posts.json", `duplicate id "${id}"`);
    seen.add(id);
    const created = when(p.createdAt, "createdAt", i) ?? now;
    return [id, p.text, p.status, when(p.scheduledAt, "scheduledAt", i), created, when(p.updatedAt, "updatedAt", i) ?? created,
      when(p.publishedAt, "publishedAt", i), str(p.urn), str(p.url), str(p.error)];
  });

  // Pictures are fetched before the transaction: only the ones the saved deck still uses.
  const pictures: [string, Buffer][] = [];
  if (isObj(data.carousel)) {
    const names = new Set([...JSON.stringify(data.carousel.deck ?? null).matchAll(ASSET_REF)].map((m) => m[1]));
    for (const n of names) {
      const b = await src.asset(n).catch(() => null);
      if (!b) bad("carousel.json", `the picture ${n} it uses could not be read`);
      pictures.push([n, b]);
    }
  }

  const done = await q.tx(async (t) => {
    // Another process may have finished the import while the files were being read.
    if ((await t.query("select key from setting where key = $1", [MARKER])).length) return true;
    const [{ id: client }] = await t.query<{ id: string }>("select id from client order by created_at, id limit 1");

    if (data.posts) {
      for (const [id, ...rest] of posts) {
        await t.query(
          `insert into post (id, client_id, text, status, scheduled_at, created_at, updated_at, published_at, urn, url, error)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [id, client, ...rest],
        );
      }
      counts.posts = data.posts.length;
    }
    if (data.voice !== null) {
      const v = data.voice;
      if (!isObj(v) || !Array.isArray(v.samples)) bad("voice.json", 'expected { "samples": [...], "profile": "..." }');
      await t.query("insert into voice (client_id, samples, profile) values ($1, $2, $3)", [client, JSON.stringify(v.samples), typeof v.profile === "string" ? v.profile : ""]);
      counts.voice = v.samples.length;
    }
    if (data.settings !== null) {
      if (!isObj(data.settings)) bad("settings.json", "expected an object");
      for (const [k, v] of Object.entries(data.settings)) await t.query("insert into setting (key, value) values ($1, $2)", [k, JSON.stringify(v)]);
      counts.settings = Object.keys(data.settings).length;
    }
    for (const list of ["ideas", "swipe", "metrics"] as const) {
      const items = data[list];
      if (!items) continue;
      for (const [i, item] of items.entries()) {
        await t.query("insert into list_item (client_id, list, position, data) values ($1, $2, $3, $4)", [client, list, i, JSON.stringify(item)]);
      }
      counts[list] = items.length;
    }
    if (data.carousel !== null) {
      const c = data.carousel;
      if (!isObj(c)) bad("carousel.json", "expected an object");
      await t.query(
        "insert into carousel_deck (client_id, deck, caption, brief, updated_at) values ($1, $2, $3, $4, $5)",
        [client, c.deck == null ? null : JSON.stringify(c.deck), typeof c.caption === "string" ? c.caption : "", typeof c.brief === "string" ? c.brief : "", str(c.updatedAt)],
      );
      counts.carousel = 1;
      for (const [n, b] of pictures) await t.query("insert into asset (name, bytes, created_at) values ($1, $2, $3) on conflict (name) do nothing", [n, b, now]);
      counts.pictures = pictures.length;
    }
    await t.query("insert into setting (key, value) values ($1, $2)", [MARKER, JSON.stringify({ at: now, counts })]);
    return false;
  });
  if (done) return { imported: false, counts: {} };

  await src.archive();
  return { imported: true, counts };
}
