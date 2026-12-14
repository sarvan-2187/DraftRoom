# Phase 1: Database Underneath Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Draftroom's whole-file JSON storage with a Postgres database (PGlite on disk by default, a real Postgres when `DATABASE_URL` is set), import existing data once, and change nothing a user can see.

**Architecture:** A tiny SQL adapter (`lib/db/sql.ts`) gives one `Sql` interface over PGlite and `pg`. Migrations are SQL strings in code, run at first use. Each kind of data gets a small module (`lib/posts.ts`, `lib/settings.ts`, `lib/voice.ts`, `lib/lists.ts`, `lib/carousel.ts`) that replaces `lib/store.ts`; API routes keep their exact request and response shapes. Every table carries `client_id`, pointing at one auto-created client, so later phases add clients without moving data.

**Tech Stack:** Next.js 14.2.35, TypeScript strict, `@electric-sql/pglite` 0.6.1, `pg` 8.23.1, `@types/pg` 8.23.1 (dev), `vitest` 5.1.2 (dev). No ORM (builder-check call, see Global Constraints).

**Spec:** `docs/superpowers/specs/2026-12-14-agency-teams-design.md` (phase 1 of 6).

## Global Constraints

- Nothing visible changes: every API route keeps its URL, request body, response body and status codes.
- Dependencies pinned to exact versions above (no `^`). No ORM; raw parameterized SQL only (the project has 4 runtime deps; an adapter is ~60 lines).
- PGlite data lives in `${DATA_DIR}/db` (`DATA_DIR` defaults to `./data`, as today). `DATABASE_URL` set → Postgres instead.
- On Vercel (`process.env.VERCEL`) without `DATABASE_URL`: every data call fails with exactly `Storage not configured: set DATABASE_URL to a Postgres database in Vercel.`
- One process per PGlite folder. A second process gets exactly `Draftroom's database is already open in another process (pid <pid>). Close the other copy and start again.`
- **Desktop gate:** if PGlite adds more than 50 MB PSS (Task 0), stop and report to the owner before any other task. The desktop is not to get a second storage implementation.
- Existing safety rules unchanged: no approve/publish with `{{...}}` or `[add: ...]`; `publishing` is saved before the LinkedIn call; drafts are never published by the scheduler.
- `lib/ai.ts` CLI sandboxing and `skills-vendor/` untouched. UI copy: no em dashes.
- Commits end with the session's `Co-Authored-By` and `Claude-Session` lines.

## Review Focus

1. **Two processes on one data folder** (Docker scaled to 2, desktop open while `npm run dev` runs): the second refuses to start with the message above; the first keeps working. → Task 1 test `refuses a second open of the same folder`.
2. **Malformed or half-written legacy JSON**, or a crash mid-import: nothing is half-imported, original files untouched, error names the file. → Task 5 tests `rolls back on a malformed file` and `re-runs cleanly after a failed import`.
3. **Scheduler tick and "Publish now" on the same post at once:** exactly one LinkedIn call. → Task 2 test `two concurrent claims publish once`.
4. **Odd legacy rows:** ids that aren't UUIDs, `scheduledAt: null`, unknown extra fields, a post stuck in `publishing` from an old crash: imported as-is, and the stuck post is never re-published. → Task 5 test `imports odd rows faithfully`.
5. **Upgrading Vercel user (GitHub storage, no `DATABASE_URL`):** a clear message, not a stack trace. → Task 1 test `explains missing DATABASE_URL on Vercel`.

---

### Task 0: Desktop memory gate

**Files:**
- Create: `scripts/measure-pglite.mjs` (kept, so the number can be re-checked on later PGlite upgrades)

- [ ] **Step 1:** `npm i -E @electric-sql/pglite@0.6.1`
- [ ] **Step 2: Write `scripts/measure-pglite.mjs`.** Reads PSS from `/proc/self/smaps_rollup` (Linux) before and after: open PGlite on a temp dir, create a table, insert 200 rows of 1 KB text, select them back, wait 2 s, read PSS again. Prints `PGlite PSS delta: <n> MB`.
- [ ] **Step 3: Run** `node scripts/measure-pglite.mjs` three times. Expected: median delta ≤ 50 MB.
- [ ] **Step 4:** If > 50 MB: stop, report the numbers to the owner, do not continue. If ≤ 50 MB: record the median in the commit message.
- [ ] **Step 5: Commit** `scripts/measure-pglite.mjs package.json package-lock.json` — "Measure PGlite memory for the desktop gate (<n> MB)".

### Task 1: Test runner, SQL adapter, migrations, opening the database

**Files:**
- Create: `vitest.config.ts`, `lib/db/sql.ts`, `lib/db/migrations.ts`, `lib/db/index.ts`
- Modify: `package.json` (scripts `"test": "vitest run"`), `.gitignore` (add `data/db/`, `data/db.lock`, `data/imported-*/`)
- Test: `tests/db.test.ts`

**Interfaces:**
- Produces:
  - `interface Sql { query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>; tx<R>(fn: (q: Sql) => Promise<R>): Promise<R>; close(): Promise<void> }` (`lib/db/sql.ts`)
  - `openPglite(dir: string | null): Promise<Sql>` (null = in-memory), `openPostgres(url: string): Sql`
  - `migrate(q: Sql): Promise<void>` (`lib/db/migrations.ts`)
  - `db(): Promise<Sql>` — memoized: chooses backend, takes the lock, migrates, runs `importLegacy` (Task 5; until then a no-op hook). `useDbForTests(q: Sql | null): void`. `defaultClientId(q: Sql): Promise<string>` (`lib/db/index.ts`)
  - `acquireLock(lockPath: string): () => void` returns a release function (`lib/db/index.ts`)

Migration 1 schema (all timestamps `timestamptz`, ids `text`):
`client(id pk, name, email null, timezone default 'UTC', created_at default now(), archived_at null)` · seeded with one row `name 'Me'` when empty ·
`post(id pk, client_id fk, text not null, status check in ('draft','approved','publishing','published','failed'), scheduled_at null, version int default 1, created_at, updated_at, published_at null, urn null, url null, error null)` ·
`voice(client_id pk fk, samples jsonb default '[]', profile text default '')` ·
`list_item(client_id fk, list check in ('ideas','swipe','metrics'), position int, data jsonb, pk (client_id, list, position))` ·
`carousel_deck(client_id pk fk, deck jsonb null, caption text default '', brief text default '', updated_at null)` ·
`asset(name pk, bytes bytea not null, created_at default now())` ·
`setting(key pk, value jsonb)` ·
`schema_migration(id int pk, applied_at default now())`.

- [ ] **Step 1:** `npm i -E pg@8.23.1 && npm i -DE @types/pg@8.23.1 vitest@5.1.2`
- [ ] **Step 2: Write failing tests** in `tests/db.test.ts`:
  - `migrates an empty database and seeds one client`: `openPglite(null)`, `migrate` → `select count(*) from client` = 1; table `post` exists.
  - `migrate twice is a no-op`: second `migrate` → still 1 client, `schema_migration` has 1 row.
  - `tx rolls back on throw`: insert inside `tx` then throw → row absent.
  - `refuses a second open of the same folder`: `acquireLock(p)` twice in one process with a live pid written → second throws the exact message from Global Constraints with this pid; after release, acquiring works.
  - `takes over a stale lock`: lock file containing pid `999999` (not running) → `acquireLock` succeeds.
  - `explains missing DATABASE_URL on Vercel`: with `VERCEL=1`, no `DATABASE_URL` → `db()` rejects with the exact message.
- [ ] **Step 3:** `npx vitest run tests/db.test.ts` → FAIL (modules missing).
- [ ] **Step 4: Implement** the three modules. `tx` on Postgres checks out a pool client and runs `BEGIN`/`COMMIT`/`ROLLBACK`; on PGlite uses `pg.transaction`. `query` inside `tx` uses that transaction. Lock file is `${DATA_DIR}/db.lock`, created with flag `wx`, content = pid; released on `process.on('exit')`. Postgres takes no lock.
- [ ] **Step 5:** `npx vitest run tests/db.test.ts` → PASS. `npm run typecheck` → no errors.
- [ ] **Step 6: Commit** — "Database adapter, migrations and single-process lock".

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

Validation and transitions move verbatim from the current routes and `lib/publish.ts` into these functions; each runs in `tx` with `select ... for update` on the row. Every update sets `updated_at` and increments `version`. Rows map to `Post` with ISO strings and `undefined` (not `null`) for absent optional fields.

- [ ] **Step 1: Write failing tests** (each test: fresh `openPglite(null)` + `migrate` + `useDbForTests`):
  - `create validates like today`: empty text → code 400 "Post text is required."; 3001 chars → 400; `approve` without time → 400 "Pick a time before approving."; `approve` with `{{x}}` → 400.
  - `editing a failed post returns it to draft` and clears `error`.
  - `published and publishing posts cannot be edited` → 409 "Already published.".
  - `two concurrent claims publish once`: approved post; `Promise.all([claimPost(id), claimPost(id)])` → exactly one `{ text }`, the other rejects "Cannot publish a publishing post.".
  - `claim blocks placeholders`: approved post with `[add: x]` → `{ blocked }`, status `failed`.
  - `duePostIds picks approved past-due only, oldest first`: draft past-due, approved future, two approved past-due → only the two, in time order.
  - `publishDue publishes due posts once` with `publishToLinkedIn` mocked (`vi.mock('@/lib/linkedin')`): returns `{ due: 2 }`, both `published` with urn/url; second `publishDue` → `due: 0`.
- [ ] **Step 2:** `npx vitest run tests/posts.test.ts` → FAIL.
- [ ] **Step 3: Implement** `lib/posts.ts`; rewrite routes, `publishPost` (claim → `publishToLinkedIn` → `finishPost`) and `publishDue` (`duePostIds` → `publishPost` each) on it. Configure the `@/` alias in `vitest.config.ts`.
- [ ] **Step 4:** tests PASS; `npm run typecheck` clean.
- [ ] **Step 5: Commit** — "Posts and publishing on the database".

### Task 3: Settings, voice and lists

**Files:**
- Create: `lib/settings.ts`, `lib/lists.ts`
- Modify: `lib/types.ts` (add `interface Settings { aiProvider?: string; tourDone?: boolean }`; remove the local copies), `lib/voice.ts`, `lib/ai.ts` (only the two settings calls at lines ~349 and ~356), `app/api/voice/route.ts`, `app/api/voice/analyze/route.ts`, `app/api/tour/route.ts`, `app/api/data/[name]/route.ts`
- Test: `tests/settings-lists.test.ts`

**Interfaces:**
- Produces:
  - `getSettings(): Promise<Settings>`; `setSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void>` (`lib/settings.ts`)
  - `getVoice(): Promise<Voice>`; `updateVoice(fn: (v: Voice) => void): Promise<Voice>` (`lib/voice.ts`, alongside the existing `EMPTY_VOICE` and `voicePrompt`)
  - `type ListName = "ideas" | "swipe" | "metrics"`; `getList(name: ListName): Promise<{ items: unknown[] }>`; `replaceList(name: ListName, items: unknown[]): Promise<void>` — delete + insert in one `tx`, `position` = array index (`lib/lists.ts`)

- [ ] **Step 1: Write failing tests:** `settings round-trip` (unset → `{}`; set `tourDone` → `{ tourDone: true }`); `voice defaults to EMPTY_VOICE and saves samples`; `replaceList keeps order and arbitrary item shapes` (items with nested objects come back deep-equal, in order); `replaceList is all-or-nothing` (a failing insert mid-list leaves the old list).
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement** and switch the callers. `lib/ai.ts`: only the settings read/write change; nothing in the CLI-sandboxing code.
- [ ] **Step 4:** tests PASS; typecheck clean.
- [ ] **Step 5: Commit** — "Settings, voice and lists on the database".

### Task 4: Carousel deck and pictures

**Files:**
- Create: `lib/carousel.ts`
- Modify: `app/api/studio/deck/route.ts`, `app/api/studio/asset/route.ts`, `app/api/studio/asset/[id]/route.ts`
- Test: `tests/carousel.test.ts`

**Interfaces:**
- Produces: `interface SavedDeck { deck: unknown; caption: string; brief: string; updatedAt?: string }`; `getDeck(): Promise<SavedDeck>`; `saveDeck(next: SavedDeck, keep: Set<string>): Promise<void>` (saves and deletes `asset` rows not in `keep`, one `tx`); `isAssetName(n: string): boolean` (same regex as today); `putAsset(name: string, data: Buffer): Promise<void>` (insert, ignore if present); `getAsset(name: string): Promise<Buffer | null>`.
- The deck GET keeps returning `remote`; it is now always `false` (saves are fast everywhere).

- [ ] **Step 1: Write failing tests:** `empty deck`; `save then load`; `save prunes unreferenced pictures` (put A and B, save keeping A → `getAsset(B)` null); `putAsset twice is fine`; `bad asset names are refused/null`.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement, switch routes. **Step 4:** PASS + typecheck.
- [ ] **Step 5: Commit** — "Carousel deck and pictures on the database".

### Task 5: One-time import of existing data

**Files:**
- Create: `lib/db/import.ts`, `lib/legacy-json.ts` (the read-only parts of today's `lib/store.ts`: local file read and GitHub Contents read, including raw asset read)
- Modify: `lib/db/index.ts` (call `importLegacy` once after `migrate`, not when `useDbForTests` is set)
- Delete: `lib/store.ts` (no remaining importers; `grep -r "lib/store"` must be empty)
- Test: `tests/import.test.ts`, fixtures in `tests/fixtures/legacy/`

**Interfaces:**
- Consumes: Tasks 1–4 tables (writes rows directly with `Sql`, not through the Task 2–4 functions, so one transaction covers everything).
- Produces:
  - `interface LegacySource { read(name: string): Promise<unknown | null>; asset(name: string): Promise<Buffer | null>; archive(): Promise<void> }`
  - `localSource(dir: string): LegacySource` — `archive` moves `posts.json voice.json settings.json ideas.json swipe.json metrics.json carousel.json carousel-assets/` (those present) into `${dir}/imported-YYYY-MM-DD/` (suffix `-2`, `-3` if taken)
  - `githubSource(): LegacySource | null` — null unless `GITHUB_TOKEN` and `GITHUB_REPO`; `archive` is a no-op
  - `importLegacy(q: Sql, src: LegacySource): Promise<{ imported: boolean; counts: Record<string, number> }>` — skipped when setting `legacyImport` exists; otherwise imports everything in one `tx`, stores `legacyImport = { at, counts }` in the same `tx`, then calls `archive()` after commit. Pictures: only those referenced by the deck (`/api/studio/asset/<name>`).
  - Malformed JSON → throws `Could not import <name>: <reason>. Your files are untouched.`

- [ ] **Step 1: Write fixtures and failing tests:**
  - `imports everything once`: fixture folder with all files + 1 picture → counts match; posts keep `id`, `status`, `scheduledAt`, `urn/url/publishedAt/error`; files moved to `imported-<today>/`; second `importLegacy` → `{ imported: false }`.
  - `imports odd rows faithfully`: post id `"abc"`, `scheduledAt: null`, extra field `foo`, status `publishing` → stored as-is (extra field dropped); `duePostIds` does not return it.
  - `rolls back on a malformed file`: `ideas.json` = `{ "items": [` → rejects with the exact message naming `ideas.json`; no rows in `post`; no `legacyImport` setting; files still in place.
  - `re-runs cleanly after a failed import`: fix the file, run again → imported once, no duplicates.
  - `empty folder marks the import done`: no files → `{ imported: true, counts: {} }`, setting written, nothing archived.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement; wire into `db()` using `githubSource() ?? localSource(DATA_DIR)`. **Step 4:** PASS, `npm test` all PASS, typecheck clean.
- [ ] **Step 5: Commit** — "Import existing JSON data into the database once".

### Task 6: Builds, Docker, desktop, docs

**Files:**
- Modify: `next.config.mjs` (`experimental.serverComponentsExternalPackages: ["@electric-sql/pglite", "pg"]`), `Dockerfile` / `docker-compose.yml` (volume comment: "database and pictures"), `desktop/prepare-server.mjs` (only if Step 2 shows PGlite files missing from the standalone output), `README.md` (Storage rows, Vercel needs `DATABASE_URL`, "Honest limits" whole-file line removed, data layout), `CLAUDE.md` ("Where things live" and rule 3: posts live in the database; add drafts through the running app's `POST /api/posts`, never by editing files), `.env.example` (`DATABASE_URL=`)

- [ ] **Step 1:** `npm run build` → succeeds. `npm test` → PASS.
- [ ] **Step 2: Standalone check:** `SELF_HOST_BUILD=1 npm run build`, copy `.next/static` and `public` as the Dockerfile does, start `node .next/standalone/server.js` with `DATA_DIR` = a temp copy of `tests/fixtures/legacy`, `APP_PASSWORD=t`. Expected: `GET /api/posts` with basic auth returns the fixture posts; fixture files moved to `imported-*`; restart → same posts, no re-import. If PGlite's wasm/data files are missing, add them via `outputFileTracingIncludes` and repeat.
- [ ] **Step 3: Desktop check:** `npm run desktop:dist` on Linux, launch the AppImage with a copy of real-shaped data, confirm Queue shows the posts and memory in the tray stays within 50 MB of the 225 MB baseline (README figure).
- [ ] **Step 4: End-to-end** with Playwright against `npm run dev` (fresh `DATA_DIR`): create a post in Compose, approve it with a time, see it in Queue as approved; reload, still there. In Studio, add a picture to a slide, wait for "Saved", open a second browser context → same deck and picture. Ideas: add one, reload, still there. Expected: all pass, no console errors.
- [ ] **Step 5:** Update docs listed above.
- [ ] **Step 6: Commit** — "Ship the database: build config, Docker, desktop, docs".
