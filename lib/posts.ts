// Posts in the database. Rules and messages are the ones the API routes have always used.
import { randomUUID } from "node:crypto";
import { db, defaultClientId } from "./db";
import { MAX_CHARS, len, hasPlaceholder, type Post, type Status } from "./types";

const httpError = (message: string, code: number) => Object.assign(new Error(message), { code });
const PLACEHOLDER_MSG = "Fill in the {{placeholders}} / [add: …] markers before approving.";

interface Row {
  id: string; text: string; status: Status; scheduled_at: string | null; version: number;
  created_at: string; updated_at: string; published_at: string | null; urn: string | null; url: string | null; error: string | null;
}

const toPost = (r: Row): Post => {
  const p: Post = { id: r.id, text: r.text, status: r.status, scheduledAt: r.scheduled_at, createdAt: r.created_at, updatedAt: r.updated_at };
  if (r.published_at) p.publishedAt = r.published_at;
  if (r.urn) p.urn = r.urn;
  if (r.url) p.url = r.url;
  if (r.error) p.error = r.error;
  return p;
};

const COLS = "id, text, status, scheduled_at, version, created_at, updated_at, published_at, urn, url, error";

function parseWhen(v: string | null | undefined): string | null {
  if (!v) return null;
  const d = new Date(v);
  if (isNaN(+d)) throw httpError("Invalid schedule time.", 400);
  return d.toISOString();
}

export async function listPosts(): Promise<Post[]> {
  const q = await db();
  const rows = await q.query<Row>(`select ${COLS} from post where client_id = $1 order by created_at, id`, [await defaultClientId(q)]);
  return rows.map(toPost);
}

export async function createPost(b: { text?: string; scheduledAt?: string | null; approve?: boolean }): Promise<Post> {
  const text = (b.text ?? "").trim();
  if (!text) throw httpError("Post text is required.", 400);
  if (len(text) > MAX_CHARS) throw httpError(`Max ${MAX_CHARS} characters.`, 400);
  if (b.approve && hasPlaceholder(text)) throw httpError(PLACEHOLDER_MSG, 400);
  const when = parseWhen(b.scheduledAt);
  if (b.approve && !when) throw httpError("Pick a time before approving.", 400);
  const q = await db();
  const now = new Date().toISOString();
  const [row] = await q.query<Row>(
    `insert into post (id, client_id, text, status, scheduled_at, created_at, updated_at)
     values ($1, $2, $3, $4, $5, $6, $6) returning ${COLS}`,
    [randomUUID(), await defaultClientId(q), text, b.approve ? "approved" : "draft", when, now],
  );
  return toPost(row);
}

export async function updatePost(id: string, b: { text?: string; scheduledAt?: string | null; status?: "draft" | "approved" }): Promise<Post> {
  const q = await db();
  const client = await defaultClientId(q);
  // Optimistic: write only if nobody changed the post since we read it; retry once on a race.
  for (let attempt = 0; attempt < 2; attempt++) {
    const [cur] = await q.query<Row>(`select ${COLS} from post where id = $1 and client_id = $2`, [id, client]);
    if (!cur) throw httpError("Not found", 404);
    if (cur.status === "published" || cur.status === "publishing") throw httpError("Already published.", 409);
    let { text, status, scheduled_at, error } = cur;
    if (b.text !== undefined) {
      const t = b.text.trim();
      if (!t || len(t) > MAX_CHARS) throw httpError(`Text must be 1-${MAX_CHARS} chars.`, 400);
      text = t;
    }
    if (b.scheduledAt !== undefined) scheduled_at = parseWhen(b.scheduledAt);
    if (b.status) {
      if (b.status === "approved" && !scheduled_at) throw httpError("Pick a time before approving.", 400);
      if (b.status === "approved" && hasPlaceholder(text)) throw httpError(PLACEHOLDER_MSG, 400);
      status = b.status;
      error = null;
    } else if (status === "failed") { status = "draft"; error = null; }
    const [row] = await q.query<Row>(
      `update post set text = $3, status = $4, scheduled_at = $5, error = $6, updated_at = $7, version = version + 1
       where id = $1 and version = $2 returning ${COLS}`,
      [id, cur.version, text, status, scheduled_at, error, new Date().toISOString()],
    );
    if (row) return toPost(row);
  }
  throw httpError("Someone else changed this post. Reload and try again.", 409);
}

export async function deletePost(id: string): Promise<void> {
  const q = await db();
  await q.query("delete from post where id = $1 and client_id = $2", [id, await defaultClientId(q)]);
}

/**
 * Marks the post 'publishing' before anything is sent, in one statement, so only one caller can win.
 * With dueBy (the scheduler), only a post that is still approved and due by then is claimed;
 * one that was moved back to draft or rescheduled meanwhile is skipped.
 */
export async function claimPost(id: string, opts: { dueBy?: Date } = {}): Promise<{ text: string } | { blocked: string } | { skipped: string }> {
  const q = await db();
  const now = new Date().toISOString();
  const [row] = opts.dueBy
    ? await q.query<{ text: string }>(
      `update post set status = 'publishing', updated_at = $2, version = version + 1
       where id = $1 and status = 'approved' and scheduled_at is not null and scheduled_at <= $3 returning text`,
      [id, now, opts.dueBy.toISOString()],
    )
    : await q.query<{ text: string }>(
      `update post set status = 'publishing', updated_at = $2, version = version + 1
       where id = $1 and status in ('approved', 'draft', 'failed') returning text`,
      [id, now],
    );
  if (!row && opts.dueBy) return { skipped: "No longer approved and due." };
  if (!row) {
    const [cur] = await q.query<{ status: string }>("select status from post where id = $1", [id]);
    if (!cur) throw new Error("Not found");
    throw new Error(`Cannot publish a ${cur.status} post.`);
  }
  if (hasPlaceholder(row.text)) {
    const blocked = "Contains unfilled {{placeholders}} / [add: …] markers.";
    await q.query("update post set status = 'failed', error = $2, updated_at = $3, version = version + 1 where id = $1", [id, blocked, now]);
    return { blocked };
  }
  return { text: row.text };
}

export async function finishPost(id: string, r: { ok: true; urn: string; url: string } | { ok: false; error: string }): Promise<void> {
  const q = await db();
  const now = new Date().toISOString();
  if (r.ok) {
    await q.query(
      "update post set status = 'published', urn = $2, url = $3, published_at = $4, error = null, updated_at = $4, version = version + 1 where id = $1",
      [id, r.urn, r.url, now],
    );
  } else {
    await q.query("update post set status = 'failed', error = $2, updated_at = $3, version = version + 1 where id = $1", [id, r.error, now]);
  }
}

/** Approved posts whose time has come, oldest first. Drafts are never included. */
export async function duePostIds(now: Date): Promise<string[]> {
  const q = await db();
  const rows = await q.query<{ id: string }>(
    "select id from post where client_id = $1 and status = 'approved' and scheduled_at is not null and scheduled_at <= $2 order by scheduled_at, id",
    [await defaultClientId(q), now.toISOString()],
  );
  return rows.map((r) => r.id);
}
