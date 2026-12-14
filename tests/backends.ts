// Every data test runs on both databases: SQLite in memory, and PGlite standing in for Postgres.
import { PGlite } from "@electric-sql/pglite";
import { openSqlite, wrapPglite, type Dialect, type Sql } from "@/lib/db/sql";
import { migrate } from "@/lib/db/migrations";

export interface Backend { name: Dialect; open: () => Promise<Sql> }

export function backends(): Backend[] {
  return [
    { name: "sqlite", open: async () => { const q = openSqlite(":memory:"); await migrate(q); return q; } },
    { name: "postgres", open: async () => { const q = wrapPglite(new PGlite()); await migrate(q); return q; } },
  ];
}
