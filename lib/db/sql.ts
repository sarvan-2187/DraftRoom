// One small async interface over SQLite (Node's built-in node:sqlite) and Postgres (pg).
// Queries are written once with $1, $2… placeholders in SQL both databases understand.
import { createRequire } from "node:module";
import { AsyncLocalStorage } from "node:async_hooks";
import type { PGlite } from "@electric-sql/pglite";

export type Dialect = "sqlite" | "postgres";

export interface Sql {
  dialect: Dialect;
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
  /** Runs fn in a transaction; a throw rolls everything back. Nested calls join the outer transaction. */
  tx<R>(fn: (q: Sql) => Promise<R>): Promise<R>;
  close(): Promise<void>;
}

// Loaded at runtime so the Next.js bundler leaves these Node-only modules alone.
const nodeRequire = createRequire(import.meta.url);

const toParam = (v: unknown) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : v);
const fromValue = (v: unknown) => (v instanceof Uint8Array && !Buffer.isBuffer(v) ? Buffer.from(v.buffer, v.byteOffset, v.byteLength) : v);
const plainRow = <T>(r: object): T => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(r)) out[k] = fromValue(v);
  return out as T;
};

/**
 * Inside tx(fn), every query made through the outer handle (for example by a helper that calls
 * db() again) joins the running transaction. Without this it would wait behind the transaction
 * on SQLite forever, and on Postgres it would run outside it.
 */
function joinable(base: Sql): Sql {
  const active = new AsyncLocalStorage<Sql>();
  return {
    dialect: base.dialect,
    query: (text, params) => (active.getStore() ?? base).query(text, params),
    tx: (fn) => {
      const t = active.getStore();
      return t ? fn(t) : base.tx((inner) => active.run(inner, () => fn(inner)));
    },
    close: () => base.close(),
  };
}

let warningSilenced = false;
/** node:sqlite is still flagged experimental; hide only that one warning. */
function silenceSqliteWarning() {
  if (warningSilenced) return;
  warningSilenced = true;
  const emit = process.emitWarning.bind(process) as (...a: unknown[]) => void;
  process.emitWarning = ((warning: unknown, ...rest: unknown[]) => {
    const msg = typeof warning === "string" ? warning : (warning as Error)?.message ?? "";
    const type = typeof rest[0] === "string" ? rest[0] : (rest[0] as { type?: string })?.type ?? (warning as Error)?.name;
    if (type === "ExperimentalWarning" && /SQLite/i.test(msg)) return;
    emit(warning, ...rest);
  }) as typeof process.emitWarning;
}

interface SqliteDb {
  exec(sql: string): void;
  prepare(sql: string): { all(...params: unknown[]): object[] };
  close(): void;
}

export function openSqlite(file: string): Sql {
  silenceSqliteWarning();
  const { DatabaseSync } = nodeRequire("node:sqlite") as { DatabaseSync: new (f: string) => SqliteDb };
  const d = new DatabaseSync(file);
  d.exec("pragma journal_mode = wal; pragma busy_timeout = 5000; pragma foreign_keys = on;");

  // One connection, one queue: an awaited step inside a transaction must not let another
  // request's query run inside that transaction.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(fn: () => T | Promise<T>): Promise<T> => {
    const p = chain.then(fn);
    chain = p.catch(() => undefined);
    return p;
  };
  const run = <T>(text: string, params: unknown[] = []): T[] =>
    d.prepare(text.replace(/\$(\d+)/g, "?$1")).all(...params.map(toParam)).map((r) => plainRow<T>(r));

  const inner: Sql = {
    dialect: "sqlite",
    query: async (text, params) => run(text, params),
    tx: (fn) => fn(inner),
    close: async () => {},
  };
  return joinable({
    dialect: "sqlite",
    query: (text, params) => serial(() => run(text, params)),
    tx: (fn) => serial(async () => {
      d.exec("begin immediate");
      try {
        const r = await fn(inner);
        d.exec("commit");
        return r;
      } catch (e) {
        // SQLite may already have rolled back (a full disk, say); keep the error that caused it.
        try { d.exec("rollback"); } catch { /* nothing left to roll back */ }
        throw e;
      }
    }),
    close: () => serial(() => d.close()),
  });
}

interface PgClient { query(text: string, params?: unknown[]): Promise<{ rows: object[] }>; release?: () => void }
interface PgPool extends PgClient { connect(): Promise<PgClient & { release(): void }>; end(): Promise<void> }

function pgSql(c: PgClient): Sql {
  const self: Sql = {
    dialect: "postgres",
    query: async (text, params = []) => (await c.query(text, params.map(toParam))).rows.map((r) => plainRow(r)),
    tx: (fn) => fn(self),
    close: async () => {},
  };
  return self;
}

export function openPostgres(url: string): Sql {
  const { Pool } = nodeRequire("pg") as { Pool: new (o: object) => PgPool };
  const pool = new Pool({ connectionString: url, max: 5 });
  return joinable({
    ...pgSql(pool),
    tx: async (fn) => {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const r = await fn(pgSql(client));
        await client.query("commit");
        return r;
      } catch (e) {
        await client.query("rollback").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  });
}

/** Tests only: PGlite is an in-process Postgres, so every test can also run on Postgres. */
export function wrapPglite(pg: PGlite): Sql {
  const wrap = (c: { query: PGlite["query"] }): Sql => {
    const self: Sql = {
      dialect: "postgres",
      query: async <T,>(text: string, params: unknown[] = []) => (await c.query<object>(text, params.map(toParam))).rows.map((r) => plainRow<T>(r)),
      tx: (fn) => fn(self),
      close: async () => {},
    };
    return self;
  };
  return joinable({ ...wrap(pg), tx: (fn) => pg.transaction((t) => fn(wrap(t))), close: () => pg.close() });
}
