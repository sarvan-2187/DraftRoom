import { describe, it, expect, afterEach } from "vitest";
import { backends } from "./backends";
import { openSqlite } from "@/lib/db/sql";
import { migrate } from "@/lib/db/migrations";
import { db, useDbForTests } from "@/lib/db";

const count = async (q: Awaited<ReturnType<ReturnType<typeof backends>[0]["open"]>>, table: string) =>
  Number((await q.query<{ n: number }>(`select cast(count(*) as integer) as n from ${table}`))[0].n);

describe.each(backends())("database on $name", ({ open }) => {
  it("migrates an empty database and seeds one client", async () => {
    const q = await open();
    expect(await count(q, "client")).toBe(1);
    expect(await count(q, "post")).toBe(0);
    await q.close();
  });

  it("migrate twice is a no-op", async () => {
    const q = await open();
    await migrate(q);
    expect(await count(q, "client")).toBe(1);
    expect(await count(q, "schema_migration")).toBe(1);
    await q.close();
  });

  it("tx rolls back on throw", async () => {
    const q = await open();
    await expect(q.tx(async (t) => {
      await t.query("insert into setting (key, value) values ($1, $2)", ["a", "1"]);
      throw new Error("boom");
    })).rejects.toThrow("boom");
    expect(await count(q, "setting")).toBe(0);
    await q.close();
  });

  it("blobs round-trip", async () => {
    const q = await open();
    await q.query("insert into asset (name, bytes, created_at) values ($1, $2, $3)", ["x", Buffer.from([1, 2, 3]), new Date().toISOString()]);
    const [row] = await q.query<{ bytes: Buffer }>("select bytes from asset where name = $1", ["x"]);
    expect(Buffer.isBuffer(row.bytes)).toBe(true);
    expect([...row.bytes]).toEqual([1, 2, 3]);
    await q.close();
  });
});

describe("sqlite connection", () => {
  it("transactions do not interleave", async () => {
    const q = openSqlite(":memory:");
    await migrate(q);
    const inTx = q.tx(async (t) => {
      await t.query("insert into setting (key, value) values ($1, $2)", ["tx", "1"]);
      await new Promise((r) => setTimeout(r, 20));
      throw new Error("rollback");
    });
    const plain = q.query("insert into setting (key, value) values ($1, $2)", ["plain", "1"]);
    await expect(inTx).rejects.toThrow("rollback");
    await plain;
    const keys = (await q.query<{ key: string }>("select key from setting order by key")).map((r) => r.key);
    expect(keys).toEqual(["plain"]);
    await q.close();
  });
});

describe("opening the database", () => {
  const env = { ...process.env };
  afterEach(() => { process.env = { ...env }; useDbForTests(null); });

  it("explains missing DATABASE_URL on Vercel", async () => {
    process.env.VERCEL = "1";
    delete process.env.DATABASE_URL;
    await expect(db()).rejects.toThrow("Storage not configured: set DATABASE_URL to a Postgres database in Vercel.");
  });
});
