import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { cpSync, mkdtempSync, rmSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { backends } from "./backends";
import { useDbForTests } from "@/lib/db";
import type { Sql } from "@/lib/db/sql";
import { importLegacy, localSource } from "@/lib/db/import";
import { listPosts, duePostIds } from "@/lib/posts";
import { getVoice } from "@/lib/voice";
import { getSettings } from "@/lib/settings";
import { getList } from "@/lib/lists";
import { getDeck, getAsset } from "@/lib/carousel";

const FIXTURE = path.join(__dirname, "fixtures", "legacy");
const PIC = `${"d".repeat(64)}.png`;
const today = () => new Date().toISOString().slice(0, 10);

describe.each(backends())("importing old JSON data on $name", ({ open }) => {
  let q: Sql, dir: string;
  beforeEach(async () => {
    q = await open();
    useDbForTests(q);
    dir = mkdtempSync(path.join(tmpdir(), "draftroom-import-"));
  });
  afterEach(async () => {
    useDbForTests(null);
    await q.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const copyFixture = () => cpSync(FIXTURE, dir, { recursive: true });

  it("imports everything once", async () => {
    copyFixture();
    const r = await importLegacy(q, localSource(dir));
    expect(r.imported).toBe(true);
    expect(r.counts).toEqual({ posts: 3, voice: 2, settings: 2, ideas: 2, swipe: 1, metrics: 1, carousel: 1, pictures: 1 });

    const posts = await listPosts();
    expect(posts.map((p) => p.status)).toEqual(["published", "approved", "failed"]);
    expect(posts[0]).toMatchObject({ id: "8b0c7a52-6c55-4c5e-9f5c-1f1a2b3c4d5e", urn: "urn:li:share:1", publishedAt: "2026-11-01T09:00:04.000Z" });
    expect(posts[1].scheduledAt).toBe("2027-01-05T09:00:00.000Z");
    expect(posts[2].error).toBe("LinkedIn token rejected (401).");
    expect(await getVoice()).toEqual({ samples: ["First real post.", "Second real post."], profile: "Short sentences. No emoji." });
    expect(await getSettings()).toEqual({ aiProvider: "claude", tourDone: true });
    expect((await getList("ideas")).items).toHaveLength(2);
    expect((await getDeck()).caption).toBe("Carousel caption");
    expect(await getAsset(PIC)).not.toBeNull();

    const left = readdirSync(dir);
    expect(left).toEqual([`imported-${today()}`]);
    expect(readdirSync(path.join(dir, `imported-${today()}`)).sort()).toContain("posts.json");

    expect(await importLegacy(q, localSource(dir))).toEqual({ imported: false, counts: {} });
    expect(await listPosts()).toHaveLength(3);
  });

  it("imports odd rows faithfully", async () => {
    writeFileSync(path.join(dir, "posts.json"), JSON.stringify({
      posts: [
        { id: "abc", text: "stuck", status: "publishing", scheduledAt: "2026-01-01T00:00:00.000Z", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", foo: 1 },
        { id: "def", text: "no time", status: "draft", scheduledAt: null, createdAt: "2026-01-02T00:00:00.000Z", updatedAt: "2026-01-02T00:00:00.000Z" },
      ],
    }));
    await importLegacy(q, localSource(dir));
    const posts = await listPosts();
    expect(posts.map((p) => [p.id, p.status, p.scheduledAt])).toEqual([["abc", "publishing", "2026-01-01T00:00:00.000Z"], ["def", "draft", null]]);
    expect(posts[0]).not.toHaveProperty("foo");
    expect(await duePostIds(new Date())).toEqual([]);
  });

  it("rolls back on a malformed file", async () => {
    copyFixture();
    writeFileSync(path.join(dir, "ideas.json"), '{ "items": [');
    await expect(importLegacy(q, localSource(dir))).rejects.toThrow(/^Could not import ideas\.json: .+\. Your files are untouched\.$/);
    expect(await listPosts()).toEqual([]);
    expect((await q.query("select key from setting where key = 'legacyImport'")).length).toBe(0);
    expect(existsSync(path.join(dir, "posts.json"))).toBe(true);
  });

  it("re-runs cleanly after a failed import", async () => {
    copyFixture();
    writeFileSync(path.join(dir, "ideas.json"), '{ "items": [');
    await expect(importLegacy(q, localSource(dir))).rejects.toThrow();
    cpSync(path.join(FIXTURE, "ideas.json"), path.join(dir, "ideas.json"));
    expect((await importLegacy(q, localSource(dir))).imported).toBe(true);
    expect(await listPosts()).toHaveLength(3);
  });

  it("empty folder marks the import done", async () => {
    expect(await importLegacy(q, localSource(dir))).toEqual({ imported: true, counts: {} });
    expect((await q.query("select key from setting where key = 'legacyImport'")).length).toBe(1);
    expect(readdirSync(dir)).toEqual([]);
  });
});
