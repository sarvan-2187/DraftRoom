import { describe, it, expect } from "vitest";
import { backends } from "./backends";

describe.each(backends())("transactions on $name", ({ open }) => {
  it("a query on the outer handle inside a transaction joins it instead of hanging", async () => {
    const q = await open();
    const r = await Promise.race([
      q.tx(async (t) => {
        await t.query("insert into setting (key, value) values ('a', '1')");
        return (await q.query<{ value: string }>("select value from setting where key = 'a'"))[0]?.value;
      }),
      new Promise((_, no) => setTimeout(() => no(new Error("hung")), 2000)),
    ]);
    expect(r).toBe("1");
    await q.close();
  });

  it("keeps the original error when the transaction fails", async () => {
    const q = await open();
    await expect(q.tx(async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    await q.close();
  });

  it("a fresh database has exactly one client", async () => {
    const q = await open();
    const { migrate } = await import("@/lib/db/migrations");
    await migrate(q);
    expect(await q.query("select id from client")).toHaveLength(1);
    await q.close();
  });
});
