import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { backends } from "./backends";
import { useDbForTests } from "@/lib/db";
import type { Sql } from "@/lib/db/sql";
import { getDeck, saveDeck, putAsset, getAsset, isAssetName } from "@/lib/carousel";

const A = `${"a".repeat(64)}.jpg`, B = `${"b".repeat(64)}.png`, C = `${"c".repeat(64)}.webp`;
const hourAgo = () => new Date(Date.now() - 3_600_000).toISOString();

describe.each(backends())("carousel on $name", ({ open }) => {
  let q: Sql;
  beforeEach(async () => { q = await open(); useDbForTests(q); });
  afterEach(async () => { useDbForTests(null); await q.close(); });

  it("empty deck", async () => {
    expect(await getDeck()).toEqual({ deck: null, caption: "", brief: "" });
  });

  it("save then load", async () => {
    const next = { deck: { slides: [{ t: "hi" }] }, caption: "cap", brief: "b", updatedAt: "2026-12-14T00:00:00.000Z" };
    await saveDeck(next, new Set());
    expect(await getDeck()).toEqual(next);
  });

  it("save prunes old unreferenced pictures", async () => {
    await putAsset(A, Buffer.from([1]));
    await putAsset(B, Buffer.from([2]));
    await q.query("update asset set created_at = $1", [hourAgo()]);
    await saveDeck({ deck: {}, caption: "", brief: "" }, new Set([A]));
    expect(await getAsset(A)).toEqual(Buffer.from([1]));
    expect(await getAsset(B)).toBeNull();
  });

  it("save keeps pictures uploaded in the last 10 minutes", async () => {
    await putAsset(C, Buffer.from([3]));
    await saveDeck({ deck: {}, caption: "", brief: "" }, new Set());
    expect(await getAsset(C)).toEqual(Buffer.from([3]));
  });

  it("putAsset twice is fine", async () => {
    await putAsset(A, Buffer.from([1]));
    await putAsset(A, Buffer.from([1]));
    expect(await getAsset(A)).toEqual(Buffer.from([1]));
  });

  it("bad asset names are refused or null", async () => {
    expect(isAssetName("../x.jpg")).toBe(false);
    expect(isAssetName(A)).toBe(true);
    await expect(putAsset("../x.jpg", Buffer.from([1]))).rejects.toThrow("Bad asset name");
    expect(await getAsset("../x.jpg")).toBeNull();
    expect(await getAsset(B)).toBeNull();
  });
});
