// Schema changes, applied in order on first use. The same SQL runs on SQLite and Postgres:
// timestamps are ISO-8601 UTC text, JSON is text, and {blob} is the one type that differs.
import { randomUUID } from "node:crypto";
import type { Sql } from "./sql";

const MIGRATIONS: { id: number; statements: string[] }[] = [
  {
    id: 1,
    statements: [
      `create table client (
        id text primary key, name text not null, email text, timezone text not null default 'UTC',
        created_at text not null, archived_at text)`,
      `create table post (
        id text primary key, client_id text not null references client (id),
        text text not null,
        status text not null check (status in ('draft', 'approved', 'publishing', 'published', 'failed')),
        scheduled_at text, version integer not null default 1,
        created_at text not null, updated_at text not null,
        published_at text, urn text, url text, error text)`,
      `create index post_due on post (client_id, status, scheduled_at)`,
      `create table voice (
        client_id text primary key references client (id),
        samples text not null default '[]', profile text not null default '')`,
      `create table list_item (
        client_id text not null references client (id),
        list text not null check (list in ('ideas', 'swipe', 'metrics')),
        position integer not null, data text not null,
        primary key (client_id, list, position))`,
      `create table carousel_deck (
        client_id text primary key references client (id),
        deck text, caption text not null default '', brief text not null default '', updated_at text)`,
      `create table asset (name text primary key, bytes {blob} not null, created_at text not null)`,
      `create table setting (key text primary key, value text not null)`,
    ],
  },
];

export async function migrate(q: Sql): Promise<void> {
  const blob = q.dialect === "postgres" ? "bytea" : "blob";
  await q.query("create table if not exists schema_migration (id integer primary key, applied_at text not null)");
  const done = new Set((await q.query<{ id: number }>("select id from schema_migration")).map((r) => Number(r.id)));
  for (const m of MIGRATIONS) {
    if (done.has(m.id)) continue;
    await q.tx(async (t) => {
      for (const s of m.statements) await t.query(s.replace("{blob}", blob));
      // The one client every install starts with, seeded in the same transaction as the schema:
      // if two servers start at once, the schema_migration key lets only one of them commit.
      if (m.id === 1) {
        await t.query("insert into client (id, name, timezone, created_at) values ($1, 'Me', 'UTC', $2)", [randomUUID(), new Date().toISOString()]);
      }
      await t.query("insert into schema_migration (id, applied_at) values ($1, $2)", [m.id, new Date().toISOString()]);
    });
  }
}
