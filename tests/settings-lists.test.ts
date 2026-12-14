import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { backends } from "./backends";
import { useDbForTests } from "@/lib/db";
import type { Sql } from "@/lib/db/sql";
import { getSettings, setSetting } from "@/lib/settings";
import { getVoice, updateVoice, EMPTY_VOICE } from "@/lib/voice";
import { getList, replaceList } from "@/lib/lists";

describe.each(backends())("settings, voice and lists on $name", ({ open }) => {
  let q: Sql;
  beforeEach(async () => { q = await open(); useDbForTests(q); });
  afterEach(async () => { useDbForTests(null); await q.close(); });

  it("settings round-trip", async () => {
    expect(await getSettings()).toEqual({});
    await setSetting("tourDone", true);
    await setSetting("aiProvider", "claude");
    await setSetting("tourDone", false);
    expect(await getSettings()).toEqual({ tourDone: false, aiProvider: "claude" });
  });

  it("voice defaults to EMPTY_VOICE and saves samples", async () => {
    expect(await getVoice()).toEqual(EMPTY_VOICE);
    const v = await updateVoice((x) => { x.samples = ["one", "two"]; });
    expect(v).toEqual({ samples: ["one", "two"], profile: "" });
    await updateVoice((x) => { x.profile = "short, punchy"; });
    expect(await getVoice()).toEqual({ samples: ["one", "two"], profile: "short, punchy" });
  });

  it("replaceList keeps order and arbitrary item shapes", async () => {
    expect(await getList("ideas")).toEqual({ items: [] });
    const items = [{ id: "b", text: "second", tags: ["x"], nested: { n: 2 } }, { id: "a", text: "first" }, "plain string", 3];
    await replaceList("ideas", items);
    expect(await getList("ideas")).toEqual({ items });
    await replaceList("ideas", [{ id: "c" }]);
    expect(await getList("ideas")).toEqual({ items: [{ id: "c" }] });
    expect(await getList("swipe")).toEqual({ items: [] });
  });

  it("replaceList is all-or-nothing", async () => {
    await replaceList("metrics", [{ id: "keep" }]);
    await expect(replaceList("metrics", [{ id: "new" }, { bad: BigInt(1) }])).rejects.toThrow();
    expect(await getList("metrics")).toEqual({ items: [{ id: "keep" }] });
  });
});
