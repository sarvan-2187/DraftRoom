# Phase 1: Database Underneath Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Draftroom's whole-file JSON storage with a database (SQLite in one file by default, Postgres when `DATABASE_URL` is set), import existing data once, and change nothing a user can see.

**Architecture:** A small SQL adapter (`lib/db/sql.ts`) gives one async `Sql` interface over Node's built-in `node:sqlite` and `pg`. SQL is written once in a portable subset (`$1` placeholders, ISO text timestamps, JSON as text, `RETURNING`, `ON CONFLICT`). Migrations are SQL strings in code with a tiny per-dialect type map. Each kind of data gets a small module (`lib/posts.ts`, `lib/settings.ts`, `lib/voice.ts`, `lib/lists.ts`, `lib/carousel.ts`) replacing `lib/store.ts`; API routes keep their exact request and response shapes. Every table carries `client_id`, pointing at one auto-created client, so later phases add clients without moving data.

**Tech Stack:** Next.js 14.2.35, TypeScript strict, `node:sqlite` (Node ≥ 22.13; Electron 45 ships Node 24.23), `pg` 8.23.1, `@types/pg` 8.23.1 (dev), `vitest` 5.1.2 (dev), `@electric-sql/pglite` 0.6.1 (dev, tests only: an in-process Postgres so every test also runs on Postgres).

**Spec:** `docs/superpowers/specs/2026-12-14-agency-teams-design.md` (phase 1 of 6).

## Global Constraints

- Nothing visible changes: every API route keeps its URL, request body, response body and status codes.
- Dependencies pinned to exact versions above (no `^`). No ORM; raw parameterized SQL only.
- SQLite file: `${DATA_DIR}/draftroom.db` (`DATA_DIR` defaults to `./data`, as today), WAL mode, `busy_timeout` 5000 ms. `DATABASE_URL` set → Postgres instead.
- On Vercel (`process.env.VERCEL`) without `DATABASE_URL`: every data call fails with exactly `Storage not configured: set DATABASE_URL to a Postgres database in Vercel.`
- Portable SQL only: no `FOR UPDATE`, no `jsonb`, no `::casts`, no `now()` in queries (timestamps come from code as ISO-8601 UTC strings). Where a read-then-write must be atomic, use a conditional `UPDATE ... WHERE <expected state> RETURNING`, or `tx`.
- Every data-module test runs on both backends (`describe.each` over SQLite `:memory:` and PGlite in-memory).
- Node's SQLite prints an `ExperimentalWarning`; suppress only that one warning (type `ExperimentalWarning`, message containing `SQLite`).
- Existing safety rules unchanged: no approve/publish with `{{...}}` or `[add: ...]`; `publishing` is saved before the LinkedIn call; drafts are never published by the scheduler.
- `lib/ai.ts` CLI sandboxing and `skills-vendor/` untouched. UI copy: no em dashes.
- Commits end with the session's `Co-Authored-By` and `Claude-Session` lines.

## Review Focus

1. **Two processes on one data folder** (desktop open while `npm run dev` runs; Docker restarted while the old container drains): both keep working (SQLite file locking + busy timeout), and a due post is published once. → Task 2 test `two processes claim once` (two SQLite connections to one temp file).
2. **Malformed or half-written legacy JSON**, or a crash mid-import: nothing is half-imported, original files untouched, error names the file. → Task 5 tests `rolls back on a malformed file` and `re-runs cleanly after a failed import`.
3. **Scheduler tick and "Publish now" on the same post at once:** exactly one LinkedIn call. → Task 2 test `two concurrent claims publish once`.
4. **Odd legacy rows:** ids that aren't UUIDs, `scheduledAt: null`, unknown extra fields, a post stuck in `publishing` from an old crash: imported as-is, and the stuck post is never re-published. → Task 5 test `imports odd rows faithfully`.
5. **Overlapping async work on one SQLite connection** (two requests at once in one server): a transaction never sees or swallows another request's queries. → Task 1 test `transactions do not interleave`.

---

### Task 1: Test runner, SQL adapter, migrations, opening the database

**Files:**
- Create: `vitest.config.ts`, `lib/db/sql.ts`, `lib/db/migrations.ts`, `lib/db/index.ts`, `tests/backends.ts` (test helper)
- Modify: `package.json` (script `"test": "vitest run"`), `.gitignore` (add `data/draftroom.db*`, `data/imported-*/`)
- Test: `tests/db.test.ts`

**Interfaces:**
- Produces:
  - `type Dialect = "sqlite" | "postgres"`; `interface Sql { dialect: Dialect; query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>; tx<R>(fn: (q: Sql) => Promise<R>): Promise<R>; close(): Promise<void> }` (`lib/db/sql.ts`)
  - `openSqlite(file: string): Sql` (`":memory:"` allowed); `openPostgres(url: string): Sql`; `wrapPglite(pg: PGlite): Sql` (tests only)
  - `migrate(q: Sql): Promise<void>` (`lib/db/migrations.ts`)
  - `db(): Promise<Sql>` memoized: chooses backend, migrates, then runs `importLegacy` (Task 5; a no-op until then). `useDbForTests(q: Sql | null): void`. `defaultClientId(q: Sql): Promise<string>` (`lib/db/index.ts`)
  - `backends(): { name: Dialect; open: () => Promise<Sql> }[]` — fresh migrated in-memory SQLite and PGlite (`tests/backends.ts`)

Adapter rules: SQLite rewrites `$N` → `?N`; returns rows as plain objects; `Uint8Array` → `Buffer`. All SQLite calls (single queries and whole transactions) go through one async queue so an awaited step inside `tx` can't let another request's query run inside that transaction. SQLite `tx` = `BEGIN IMMEDIATE` / `COMMIT` / `ROLLBACK`. Postgres `tx` checks out a pool client.

Migration 1 schema (`ts` = text holding ISO-8601 UTC; `blob` = `blob` on SQLite, `bytea` on Postgres; ids text):
`client(id pk, name not null, email null, timezone not null default 'UTC', created_at ts not null, archived_at ts null)` seeded with one row `name 'Me'` when empty ·
`post(id pk, client_id not null references client, text not null, status not null check in ('draft','approved','publishing','published','failed'), scheduled_at ts null, version integer not null default 1, created_at ts not null, updated_at ts not null, published_at ts null, urn null, url null, error null)` + index `(client_id, status, scheduled_at)` ·
`voice(client_id pk references client, samples text not null default '[]', profile text not null default '')` ·
`list_item(client_id references client, list text check in ('ideas','swipe','metrics'), position integer, data text not null, primary key (client_id, list, position))` ·
`carousel_deck(client_id pk references client, deck text null, caption text not null default '', brief text not null default '', updated_at ts null)` ·
`asset(name pk, bytes blob not null, created_at ts not null)` ·
`setting(key pk, value text not null)` ·
`schema_migration(id integer pk, applied_at ts not null)`.

- [ ] **Step 1:** `npm i -E pg@8.23.1 && npm i -DE @types/pg@8.23.1 vitest@5.1.2 @electric-sql/pglite@0.6.1`
- [ ] **Step 2: Write failing tests** in `tests/db.test.ts`, each on both backends:
  - `migrates an empty database and seeds one client`: `select count(*) as n from client` → 1; `post` exists.
  - `migrate twice is a no-op`: still 1 client; `schema_migration` has 1 row.
  - `tx rolls back on throw`: insert in `tx`, throw → row absent.
  - `transactions do not interleave` (SQLite): start `tx` that inserts, awaits 20 ms, then throws; meanwhile a plain insert of another row → after both settle, the plain row exists and the tx row doesn't.
  - `blobs round-trip`: insert 3 bytes into `asset` → read back as equal `Buffer`.
  - `explains missing DATABASE_URL on Vercel`: `VERCEL=1`, no `DATABASE_URL` → `db()` rejects with the exact message.
- [ ] **Step 3:** `npx vitest run tests/db.test.ts` → FAIL (modules missing).
- [ ] **Step 4: Implement** the modules. Load `node:sqlite` through `createRequire(import.meta.url)` style runtime require so webpack doesn't try to bundle it.
- [ ] **Step 5:** tests PASS; `npm run typecheck` clean; `npm run build` succeeds (proves the Next bundle accepts `node:sqlite` and `pg`; if not, add them to `experimental.serverComponentsExternalPackages`).
- [ ] **Step 6: Commit** — "Database adapter (SQLite and Postgres) and migrations".

### Task 2: Posts and publishing on the database

**Files:**
- Create: `lib/posts.ts`
- Modify: `app/api/posts/route.ts`, `app/api/posts/[id]/route.ts`, `lib/publish.ts`, `lib/due.ts`
- Test: `tests/posts.test.ts`

**Interfaces:**
- Consumes: `db`, `defaultClientId`, `Sql` (Task 1); `Post`, `len`, `MAX_CHARS`, `hasPlaceholder` (`lib/types.ts`)
- Produces (all throw `Object.assign(new Error(msg), { code })` with today's messages and codes):
  - `listPosts(): Promise<Post[]>` ordered by `created_at`
  - `createPost(b: { text?: string; scheduledAt?: string | null; approve?: boolean }): Promise<Post>`
  - `updatePost(id: string, b: { text?: string; scheduledAt?: string | null; status?: "draft" | "approved" }): Promise<Post>`
  - `deletePost(id: string): Promise<void>`
  - `claimPost(id: string): Promise<{ text: string } | { blocked: string }>`
  - `finishPost(id: string, r: { ok: true; urn: string; url: string } | { ok: false; error: string }): Promise<void>`
  - `duePostIds(now: Date): Promise<string[]>` — `approved`, `scheduled_at <= now`, oldest first

Validation and transitions move verbatim from the current routes and `lib/publish.ts`. `updatePost` runs in `tx` (read, validate, write with `where id = $1 and version = $read_version`; zero rows → retry once, then 409 "Someone else changed this post. Reload and try again."). `claimPost` is one conditional `UPDATE post SET status='publishing' ... WHERE id=$1 AND status IN ('approved','draft','failed') RETURNING text`; no row → read status for today's error message; a placeholder found → set `failed` with today's error. Every write sets `updated_at` and increments `version`. Rows map to `Post` with ISO strings and `undefined` (not `null`) for absent optional fields.

- [ ] **Step 1: Write failing tests** (both backends):
  - `create validates like today`: empty text → 400 "Post text is required."; 3001 chars → 400; `approve` without time → 400 "Pick a time before approving."; `approve` with `{{x}}` → 400.
  - `editing a failed post returns it to draft` and clears `error`.
  - `published and publishing posts cannot be edited` → 409 "Already published.".
  - `two concurrent claims publish once`: `Promise.all([claimPost(id), claimPost(id)])` → exactly one `{ text }`; the other rejects "Cannot publish a publishing post.".
  - `two processes claim once` (SQLite only): two `openSqlite` connections on one temp file, each claims the same approved post → exactly one wins.
  - `claim blocks placeholders`: approved post with `[add: x]` → `{ blocked }`, status `failed`.
  - `duePostIds picks approved past-due only, oldest first`.
  - `publishDue publishes due posts once` with `@/lib/linkedin` mocked: `{ due: 2 }`, both `published` with urn/url; second run `due: 0`.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement** `lib/posts.ts`; rewrite routes, `publishPost` (claim → `publishToLinkedIn` → `finishPost`) and `publishDue` (`duePostIds` → `publishPost` each). `@/` alias in `vitest.config.ts`.
- [ ] **Step 4:** tests PASS; typecheck clean.
- [ ] **Step 5: Commit** — "Posts and publishing on the database".

### Task 3: Settings, voice and lists

**Files:**
- Create: `lib/settings.ts`, `lib/lists.ts`
- Modify: `lib/types.ts` (add `interface Settings { aiProvider?: string; tourDone?: boolean }`, remove local copies), `lib/voice.ts`, `lib/ai.ts` (only the two settings calls), `app/api/voice/route.ts`, `app/api/voice/analyze/route.ts`, `app/api/tour/route.ts`, `app/api/data/[name]/route.ts`
- Test: `tests/settings-lists.test.ts`

**Interfaces:**
- Produces: `getSettings(): Promise<Settings>`; `setSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void>` (`lib/settings.ts`, one row per key, value JSON text) · `getVoice(): Promise<Voice>`; `updateVoice(fn: (v: Voice) => void): Promise<Voice>` (`lib/voice.ts`) · `type ListName = "ideas" | "swipe" | "metrics"`; `getList(name: ListName): Promise<{ items: unknown[] }>`; `replaceList(name: ListName, items: unknown[]): Promise<void>` (delete + insert in one `tx`, `position` = index) (`lib/lists.ts`)

- [ ] **Step 1: Write failing tests** (both backends): `settings round-trip`; `voice defaults to EMPTY_VOICE and saves samples`; `replaceList keeps order and arbitrary item shapes`; `replaceList is all-or-nothing` (an item that can't be serialized, e.g. a BigInt, mid-list → old list intact).
- [ ] **Step 2:** FAIL. **Step 3:** implement and switch callers (in `lib/ai.ts` only the settings read/write change). **Step 4:** PASS + typecheck.
- [ ] **Step 5: Commit** — "Settings, voice and lists on the database".

### Task 4: Carousel deck and pictures

**Files:**
- Create: `lib/carousel.ts`
- Modify: `app/api/studio/deck/route.ts`, `app/api/studio/asset/route.ts`, `app/api/studio/asset/[id]/route.ts`
- Test: `tests/carousel.test.ts`

**Interfaces:**
- Produces: `interface SavedDeck { deck: unknown; caption: string; brief: string; updatedAt?: string }`; `getDeck(): Promise<SavedDeck>`; `saveDeck(next: SavedDeck, keep: Set<string>): Promise<void>` (save + delete `asset` rows not in `keep`, one `tx`); `isAssetName(n: string): boolean` (today's regex); `putAsset(name: string, data: Buffer): Promise<void>` (`on conflict do nothing`); `getAsset(name: string): Promise<Buffer | null>`. Deck GET keeps returning `remote`, now always `false`.

- [ ] **Step 1: Write failing tests** (both backends): `empty deck`; `save then load`; `save prunes unreferenced pictures`; `putAsset twice is fine`; `bad asset names are refused or null`.
- [ ] **Step 2:** FAIL. **Step 3:** implement, switch routes. **Step 4:** PASS + typecheck.
- [ ] **Step 5: Commit** — "Carousel deck and pictures on the database".

### Task 5: One-time import of existing data

**Files:**
- Create: `lib/db/import.ts`, `lib/legacy-json.ts` (read-only parts of today's `lib/store.ts`: local file read, GitHub Contents read, raw asset read)
- Modify: `lib/db/index.ts` (call `importLegacy` once after `migrate`, not when `useDbForTests` is set)
- Delete: `lib/store.ts` (`grep -rn "lib/store" app lib` must be empty)
- Test: `tests/import.test.ts`, fixtures `tests/fixtures/legacy/`

**Interfaces:**
- Consumes: Task 1 tables (writes rows directly in one `tx`).
- Produces:
  - `interface LegacySource { read(name: string): Promise<unknown | null>; asset(name: string): Promise<Buffer | null>; archive(): Promise<void> }`
  - `localSource(dir: string): LegacySource` — `archive` moves `posts.json voice.json settings.json ideas.json swipe.json metrics.json carousel.json carousel-assets/` (those present) into `${dir}/imported-YYYY-MM-DD/` (suffix `-2`, `-3` if taken)
  - `githubSource(): LegacySource | null` — null unless `GITHUB_TOKEN` and `GITHUB_REPO`; `archive` is a no-op
  - `importLegacy(q: Sql, src: LegacySource): Promise<{ imported: boolean; counts: Record<string, number> }>` — skipped when setting `legacyImport` exists; else imports everything in one `tx`, writes `legacyImport = { at, counts }` in the same `tx`, then `archive()` after commit. Pictures: only those the deck references (`/api/studio/asset/<name>`). Malformed JSON → throws `Could not import <name>: <reason>. Your files are untouched.`

- [ ] **Step 1: Fixtures and failing tests** (both backends where a database is involved):
  - `imports everything once`: counts match; posts keep `id`, `status`, `scheduledAt`, `urn/url/publishedAt/error`; files moved to `imported-<today>/`; second run → `{ imported: false }`.
  - `imports odd rows faithfully`: id `"abc"`, `scheduledAt: null`, extra field `foo`, status `publishing` → stored as-is (extra field dropped); `duePostIds` never returns it.
  - `rolls back on a malformed file`: `ideas.json` = `{ "items": [` → rejects with the exact message naming `ideas.json`; no posts; no `legacyImport`; files in place.
  - `re-runs cleanly after a failed import`: fix the file, run again → imported once, no duplicates.
  - `empty folder marks the import done`: `{ imported: true, counts: {} }`, setting written, nothing archived.
- [ ] **Step 2:** FAIL. **Step 3:** implement; `db()` uses `githubSource() ?? localSource(DATA_DIR)`. **Step 4:** `npm test` all PASS, typecheck clean.
- [ ] **Step 5: Commit** — "Import existing JSON data into the database once".

### Task 6: Builds, Docker, desktop, docs

**Files:**
- Modify: `next.config.mjs` (only if Task 1 Step 5 needed it), `docker-compose.yml` (volume comment: "database and pictures"), `README.md` (storage rows; Vercel needs `DATABASE_URL`; whole-file line removed from "Honest limits"; data layout), `CLAUDE.md` ("Where things live" and rule 3: posts live in the database; add drafts through the running app's `POST /api/posts`, never by editing files), `.env.example` (`DATABASE_URL=`)

- [ ] **Step 1:** `npm run build` → succeeds; `npm test` → PASS.
- [ ] **Step 2: Standalone check:** `SELF_HOST_BUILD=1 npm run build`, copy `.next/static` and `public` as the Dockerfile does, start `node .next/standalone/server.js` with `DATA_DIR` = temp copy of `tests/fixtures/legacy`, `APP_PASSWORD=t`. Expected: `GET /api/posts` (basic auth) returns the fixture posts; files moved to `imported-*`; restart → same posts, no re-import.
- [ ] **Step 3: Desktop check:** run the packaged server under Electron's Node (`ELECTRON_RUN_AS_NODE=1 desktop/node_modules/electron/dist/electron .next/standalone/server.js`) with the same fixture copy → same result. Measure its PSS against the same run on the commit before Task 1: increase ≤ 10 MB.
- [ ] **Step 4: End-to-end** with Playwright against `npm run dev` (fresh `DATA_DIR`): create a post in Compose, approve it with a time, see it in Queue as approved; reload, still there. In Studio add a picture, wait for "Saved", open a second browser context → same deck and picture. Ideas: add one, reload, still there. No console errors.
- [ ] **Step 5:** Update docs listed above.
- [ ] **Step 6: Commit** — "Ship the database: Docker, desktop, docs".
