import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { backends } from "./backends";
import { useDbForTests } from "@/lib/db";
import { openSqlite, type Sql } from "@/lib/db/sql";
import { migrate } from "@/lib/db/migrations";
import { createPost, updatePost, deletePost, listPosts, claimPost, finishPost, duePostIds } from "@/lib/posts";

vi.mock("@/lib/linkedin", () => ({
  publishToLinkedIn: vi.fn(async (text: string) => ({ urn: `urn:li:share:${text.length}`, url: "https://www.linkedin.com/feed/update/x" })),
}));

const past = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const future = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
const codeOf = async (p: Promise<unknown>) => p.then(() => 0, (e: { code?: number; message: string }) => e.code ?? -1);

describe.each(backends())("posts on $name", ({ open }) => {
  let q: Sql;
  beforeEach(async () => { q = await open(); useDbForTests(q); });
  afterEach(async () => { useDbForTests(null); await q.close(); });

  it("create validates like today", async () => {
    await expect(createPost({ text: "  " })).rejects.toThrow("Post text is required.");
    expect(await codeOf(createPost({ text: "  " }))).toBe(400);
    expect(await codeOf(createPost({ text: "x".repeat(3001) }))).toBe(400);
    await expect(createPost({ text: "hi", approve: true })).rejects.toThrow("Pick a time before approving.");
    expect(await codeOf(createPost({ text: "hi {{x}}", approve: true, scheduledAt: future(5) }))).toBe(400);
    const p = await createPost({ text: " hello ", scheduledAt: future(5), approve: true });
    expect(p).toMatchObject({ text: "hello", status: "approved" });
    expect(p.error).toBeUndefined();
    expect((await listPosts()).map((x) => x.id)).toEqual([p.id]);
  });

  it("editing a failed post returns it to draft", async () => {
    const p = await createPost({ text: "a", scheduledAt: future(5), approve: true });
    await q.query("update post set status = 'failed', error = 'LinkedIn said no' where id = $1", [p.id]);
    const u = await updatePost(p.id, { text: "b" });
    expect(u).toMatchObject({ text: "b", status: "draft" });
    expect(u.error).toBeUndefined();
  });

  it("published and publishing posts cannot be edited", async () => {
    const p = await createPost({ text: "a" });
    for (const s of ["published", "publishing"]) {
      await q.query("update post set status = $2 where id = $1", [p.id, s]);
      await expect(updatePost(p.id, { text: "b" })).rejects.toThrow("Already published.");
      expect(await codeOf(updatePost(p.id, { text: "b" }))).toBe(409);
    }
    expect(await codeOf(updatePost("nope", { text: "b" }))).toBe(404);
  });

  it("approving needs a time and no placeholders", async () => {
    const p = await createPost({ text: "a [add: number]" });
    await expect(updatePost(p.id, { status: "approved" })).rejects.toThrow("Pick a time before approving.");
    await updatePost(p.id, { scheduledAt: future(5) });
    await expect(updatePost(p.id, { status: "approved" })).rejects.toThrow("Fill in the {{placeholders}}");
  });

  it("delete removes the post", async () => {
    const p = await createPost({ text: "a" });
    await deletePost(p.id);
    expect(await listPosts()).toEqual([]);
  });

  it("two concurrent claims publish once", async () => {
    const p = await createPost({ text: "a", scheduledAt: past(1), approve: true });
    const results = await Promise.allSettled([claimPost(p.id), claimPost(p.id)]);
    const won = results.filter((r) => r.status === "fulfilled");
    expect(won).toHaveLength(1);
    expect((won[0] as PromiseFulfilledResult<unknown>).value).toEqual({ text: "a" });
    const lost = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
    expect(lost.reason.message).toBe("Cannot publish a publishing post.");
  });

  it("claim blocks placeholders", async () => {
    const p = await createPost({ text: "a", scheduledAt: past(1), approve: true });
    await q.query("update post set text = 'a [add: x]' where id = $1", [p.id]);
    expect(await claimPost(p.id)).toHaveProperty("blocked");
    const [row] = await listPosts();
    expect(row.status).toBe("failed");
    expect(row.error).toMatch(/placeholders/);
  });

  it("duePostIds picks approved past-due only, oldest first", async () => {
    const d = await createPost({ text: "draft", scheduledAt: past(9) });
    const f = await createPost({ text: "future", scheduledAt: future(9), approve: true });
    const late = await createPost({ text: "late", scheduledAt: past(2), approve: true });
    const later = await createPost({ text: "earliest", scheduledAt: past(5), approve: true });
    expect(await duePostIds(new Date())).toEqual([later.id, late.id]);
    expect([d.id, f.id]).not.toContain((await duePostIds(new Date()))[0]);
  });

  it("publishDue publishes due posts once", async () => {
    const { publishDue } = await import("@/lib/due");
    await createPost({ text: "one", scheduledAt: past(2), approve: true });
    await createPost({ text: "two", scheduledAt: past(1), approve: true });
    const r = await publishDue();
    expect(r.due).toBe(2);
    expect(r.results.every((x) => x.ok)).toBe(true);
    const posts = await listPosts();
    expect(posts.every((p) => p.status === "published" && p.urn && p.url && p.publishedAt)).toBe(true);
    expect((await publishDue()).due).toBe(0);
  });

  it("the scheduler only claims posts that are still approved and due", async () => {
    const now = new Date();
    const a = await createPost({ text: "a", scheduledAt: past(1), approve: true });
    const b = await createPost({ text: "b", scheduledAt: past(1), approve: true });
    expect(await duePostIds(now)).toHaveLength(2);
    await updatePost(a.id, { status: "draft" });
    await updatePost(b.id, { scheduledAt: future(30) });
    expect(await claimPost(a.id, { dueBy: now })).toHaveProperty("skipped");
    expect(await claimPost(b.id, { dueBy: now })).toHaveProperty("skipped");
    expect((await listPosts()).map((p) => p.status).sort()).toEqual(["approved", "draft"]);
  });

  it("publishDue skips a post moved back to draft while it ran", async () => {
    const { publishDue } = await import("@/lib/due");
    const { publishToLinkedIn } = await import("@/lib/linkedin");
    const a = await createPost({ text: "first", scheduledAt: past(2), approve: true });
    const b = await createPost({ text: "second", scheduledAt: past(1), approve: true });
    vi.mocked(publishToLinkedIn).mockImplementationOnce(async () => {
      await updatePost(b.id, { status: "draft" });
      return { urn: "urn:li:share:9", url: "https://www.linkedin.com/feed/update/y" };
    });
    const r = await publishDue();
    expect(r.results.find((x) => x.id === a.id)?.ok).toBe(true);
    expect(r.results.find((x) => x.id === b.id)?.ok).toBe(false);
    expect((await listPosts()).find((p) => p.id === b.id)?.status).toBe("draft");
  });

  it("finishPost records a failure", async () => {
    const p = await createPost({ text: "a", scheduledAt: past(1), approve: true });
    await claimPost(p.id);
    await finishPost(p.id, { ok: false, error: "LinkedIn token rejected" });
    const [row] = await listPosts();
    expect(row).toMatchObject({ status: "failed", error: "LinkedIn token rejected" });
  });
});

describe("two processes on one SQLite file", () => {
  it("two processes claim once", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "draftroom-"));
    const file = path.join(dir, "draftroom.db");
    const a = openSqlite(file);
    await migrate(a);
    const b = openSqlite(file);
    useDbForTests(a);
    const p = await createPost({ text: "a", scheduledAt: past(1), approve: true });
    const first = await claimPost(p.id);
    useDbForTests(b);
    await expect(claimPost(p.id)).rejects.toThrow("Cannot publish a publishing post.");
    expect(first).toEqual({ text: "a" });
    useDbForTests(null);
    await a.close(); await b.close();
    rmSync(dir, { recursive: true, force: true });
  });
});
