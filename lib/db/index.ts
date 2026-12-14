// The app's one database connection: SQLite in DATA_DIR by default, Postgres when DATABASE_URL is set.
import { mkdirSync } from "node:fs";
import path from "node:path";
import { openPostgres, openSqlite, type Sql } from "./sql";
import { migrate } from "./migrations";

export const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(process.cwd(), "data");

/** Set by the one-time import (lib/db/import.ts) so this module doesn't depend on it. */
type AfterOpen = (q: Sql) => Promise<void>;

// Kept on globalThis: Next.js can load this module more than once per process, and two SQLite
// connections in one process would block each other.
const g = globalThis as { __draftroomDb?: Promise<Sql>; __draftroomTestDb?: Sql | null; __draftroomAfterOpen?: AfterOpen };

export function setAfterOpen(fn: AfterOpen): void { g.__draftroomAfterOpen = fn; }

export function useDbForTests(q: Sql | null): void {
  g.__draftroomTestDb = q;
  g.__draftroomDb = undefined;
}

export function db(): Promise<Sql> {
  if (g.__draftroomTestDb) return Promise.resolve(g.__draftroomTestDb);
  if (!g.__draftroomDb) {
    g.__draftroomDb = open().catch((e) => { g.__draftroomDb = undefined; throw e; });
  }
  return g.__draftroomDb;
}

async function open(): Promise<Sql> {
  const url = process.env.DATABASE_URL;
  if (!url && process.env.VERCEL) throw new Error("Storage not configured: set DATABASE_URL to a Postgres database in Vercel.");
  let q: Sql;
  if (url) q = openPostgres(url);
  else {
    mkdirSync(DATA_DIR, { recursive: true });
    q = openSqlite(path.join(DATA_DIR, "draftroom.db"));
  }
  await migrate(q);
  if (g.__draftroomAfterOpen) await g.__draftroomAfterOpen(q);
  return q;
}

const clientIds = new WeakMap<Sql, string>();
/** The install's own client. Phase 1 has exactly one; later phases pass a client id explicitly. */
export async function defaultClientId(q: Sql): Promise<string> {
  const known = clientIds.get(q);
  if (known) return known;
  const [row] = await q.query<{ id: string }>("select id from client order by created_at, id limit 1");
  clientIds.set(q, row.id);
  return row.id;
}
