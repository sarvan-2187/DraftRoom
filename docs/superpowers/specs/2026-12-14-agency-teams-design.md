# Draftroom for agencies: design

Status: ready for approval · 2026-12-14

## Intent and the why

Draftroom today is a single-user tool: one password, one LinkedIn profile, whole-file JSON saves. The goal is to make it work for **an agency that manages several clients' personal LinkedIn profiles, with ghostwriters writing in each client's voice and each client approving every post before it goes out.**

Why: to grow Draftroom from a personal tool into something other people use, while keeping what makes it different: drafts in the client's own voice, a strict approval rule, and data the agency owns. The pitch is *"your clients' drafts never sit in someone else's tool."*

## Decisions made in the conversation

These were decided by the owner and are not open to the builder:

1. **Who:** an agency, several client profiles, ghostwriters. Not company pages, not employee advocacy.
2. **Approval:** the client approves each post before it goes out. Nobody at the agency can approve on a client's behalf.
3. **How the client approves:** an approval link plus a one-time code sent to the client's email. **No client login or account.**
4. **Hosting:** each agency runs its own copy (one install = one agency). Open source. No hosted multi-agency service.
5. **Approach A:** keep the Next.js app; replace the JSON files with a real database.

## Goals

- An agency can add clients, assign ghostwriters to them, and keep each client's posts, calendar, ideas, voice, carousels and analytics separate.
- Each client connects their own LinkedIn once; posts publish as that client.
- A ghostwriter sends drafts to the client; the client approves or requests changes from a link with a one-time code; only approved posts publish.
- Several people can work at the same time without overwriting each other.
- A solo creator still works: an agency of one with one client (themselves).

## Non-goals (for this version)

- LinkedIn company pages (needs LinkedIn's Community Management API approval).
- Hosting Draftroom as a service for many agencies; billing; sign-ups.
- Clients editing post text. Clients approve or request changes with a note.
- Live co-editing of one post by two people at once.
- Using a person's own Claude/ChatGPT/Copilot login for agency work (personal subscriptions can't be shared).
- Approval over WhatsApp or Slack bots. The link can be pasted there by hand.

## Anti-goals (failure even if it technically works)

- A post goes out under a client's name that the client did not approve in that exact text, at that exact time.
- One client's drafts, voice or analytics are visible to another client, or to a ghostwriter not assigned to that client.
- A post publishes twice.
- A client's LinkedIn connection silently expires and scheduled posts fail without anyone being told in advance.
- The agency's data or tokens end up anywhere the agency did not choose.

## Constraints

- **LinkedIn:** each client authorizes the agency's own LinkedIn developer app (OAuth, scopes `openid profile w_member_social`). Tokens last about 60 days and cannot be refreshed without LinkedIn partner status, so clients reconnect every ~60 days. Each agency registers its own LinkedIn app; Draftroom never ships a shared one.
- **AI:** team installs use an API key (Anthropic, optionally OpenAI) set by the agency. The CLI-login engines in `lib/ai.ts` stay available for the desktop/solo setup only, with their existing sandboxing unchanged.
- **Email:** approval links and codes need outbound email. The agency configures SMTP (any provider). Without email configured, the app refuses to send drafts for approval rather than falling back to something weaker.
- **Hosting:** Docker is the primary install (always-on, minute-by-minute scheduler already in `instrumentation.node.ts`). Vercel is supported but needs a paid plan for frequent cron; the free daily cron is not acceptable for an agency and the setup docs say so.
- **Desktop app** stays personal/single-user. Approval links need an always-reachable server.
- **Desktop memory** must stay low (CLAUDE.md). Measured 2026-12-14: PGlite adds ~105 MB per launch (~280 MB on first launch), Node's built-in SQLite adds 3.5 MB. Hence SQLite for desktop and Docker (decided by the owner after the measurement).
- Existing safety rules carry over unchanged: no `{{...}}` / `[add: ...]` text can be approved or published; posts are marked `publishing` before the LinkedIn call; comments/replies/DMs are drafted, never posted.
- `skills-vendor/` is not edited.

## Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| **A** | Same Next.js app, real database: SQLite (Node's built-in `node:sqlite`, one file) for desktop and Docker, Postgres when `DATABASE_URL` is set (Vercel, bigger installs); per-row saves, email-link logins for staff, signed approval links with one-time codes | ~4–6 weeks plus ~2–3 days for SQL that runs on both databases (every test runs on both); `node:sqlite` is still marked experimental in Node | **Picked.** Builds on what exists, one database the agency owns, holds up at agency size. PGlite everywhere was the first version of A; dropped after it measured ~105 MB on the desktop |
| B | Keep JSON files, split per client and per post, with write locks | ~2–3 weeks, but cross-client queries read hundreds of files, tokens in files, GitHub rate limits on Vercel; breaks around 5+ people | Dropped |
| C | Supabase for auth, database, storage | Ready-made auth and access rules, but self-hosting Supabase is ~10 services, so agencies would use Supabase cloud and data would sit in someone else's tool | Dropped: works against the why |

## The design

### People and access

- **Agency staff** sign in with an email link (passwordless). The first person to set up an install becomes **Admin**. `APP_PASSWORD` basic auth is removed for team installs.
- Roles:
  - **Admin:** adds/removes clients and staff, connects services (AI key, SMTP, LinkedIn app), sees every client.
  - **Ghostwriter:** sees and works only on clients they are assigned to. Writes, edits, schedules, sends for approval, manages that client's ideas, voice, carousels, analytics.
- **Nobody at the agency can approve.** The publish path must refuse any post without a valid client approval, regardless of who triggers it (cron, "Publish now", API).
- **Protecting approval from staff (decided: level B).** Only an Admin can change a client's email. When it changes, the **old address is emailed** ("Your approval email for <agency> was changed to …") and the change is in the audit log. Reconnecting LinkedIn must be the **same LinkedIn account** (`member_urn`) as before; connecting a different account needs an Admin's confirmation and is logged. A ghostwriter can't quietly redirect approvals or swap the account posts go out on. Considered and not chosen: A (anyone edits, log only) and C (client must confirm every change from the old address, which stalls when a client has lost that inbox).
- **Clients** have no account. They are identified by their email address on the client record, used for approval codes and LinkedIn connection invites.

### Clients

Each client has: name, email, LinkedIn connection (encrypted token, expiry, LinkedIn member id and name), voice (samples + profile, as `data/voice.json` today), and their own posts, ideas, swipe items, metrics and carousel decks.

**Connecting LinkedIn:** the Admin or ghostwriter sends the client a "Connect your LinkedIn" link (by email, or copied). The client authorizes the agency's LinkedIn app; the token is stored encrypted against that client. **7 days before expiry**, the client and the assigned ghostwriters get an email with a reconnect link; the client's page shows a warning. An expired or missing connection blocks scheduling-to-publish for that client and is shown on the dashboard.

### Post lifecycle

`draft → awaiting_approval → approved → publishing → published | failed`, plus `changes_requested` (back to the ghostwriter with the client's note).

- A ghostwriter selects one or more drafts with a scheduled time and **sends them for approval**. Each post's text and time are frozen into an approval request.
- **An approval covers exact text + exact time.** It stores a hash of both. Any text edit after approval returns the post to `draft` (must be re-sent). A **time-only** change sends the client a lighter request: "confirm new time" (one click, same code flow).
- **If the client hasn't approved by the scheduled time,** the post does not publish. It stays `awaiting_approval`, is flagged overdue, and the ghostwriter is emailed. The client gets **a reminder email the day before** a pending post's time.
- **Timing tolerance.** A post counts as "at the approved time" if it goes out within **2 hours** after it. Past that (server was down, LinkedIn kept failing), it is not published: it's marked `failed` ("missed its approved time") and needs a time-only confirm for a new time. Retries after a LinkedIn error inside the 2-hour window need no new approval. *Builder-check call.*
- **Publish now** on an approved post is a time change: it needs a time-only confirm from the client. *Builder-check call.*
- **Time-only change pending:** the post leaves `approved` and goes to `awaiting_approval`; it does **not** publish at the old time, because the agency deliberately moved it. *Builder-check call.*
- **Overdue approval:** once a post's time has passed without approval, the link shows it as expired; the ghostwriter picks a new time and re-sends. *Builder-check call.*
- **Text only in this version.** Team installs publish text posts, as the cron does today. Carousels stay PDFs the client or agency uploads by hand; the approval covers text and time only. *Builder-check call.*
- **Timezones.** Each client has a timezone (set when the client is added). The approval page, emails and the day-before reminder show times in the client's timezone with its name ("09:00 London time"); staff screens show both when they differ. *Builder-check call.*
- Publishing re-checks, at the moment of publishing: status `approved`, approval hash matches current text + time, no placeholders, client's LinkedIn connected. Any mismatch → not published, marked `failed` with the reason.

### The approval link (client side)

```
┌──────────────────────────────────────────────┐
│  Review posts for Priya Sharma        3 left │
│  Enter the 6-digit code we emailed you  [______] │
├──────────────────────────────────────────────┤
│  Tue 14 Jan · 09:00                          │
│  ┌ LinkedIn preview ────────────────────────┐│
│  │ Most hiring managers read a CV in 7...   ││
│  └──────────────────────────────────────────┘│
│  [ Approve ]   [ Request changes ▸ note ]    │
├──────────────────────────────────────────────┤
│  Thu 16 Jan · 12:30   …next post             │
└──────────────────────────────────────────────┘
```

- The email says "N posts from <ghostwriter> are waiting for your OK" with the link. The ghostwriter can also copy the link to paste into WhatsApp/Slack; the **code always goes to the client's email**, so a forwarded link alone can't approve.
- Rules: the link is a random, unguessable token tied to one client; valid **7 days** or until every post in it is answered. Opening it asks for a **6-digit code** emailed at that moment, valid **10 minutes**. **5 wrong codes lock the link**; the ghostwriter sends a new one. A successful code opens a session for that link only (~30 minutes).
- The page shows only that client's posts in that request, as LinkedIn previews with date and time. No navigation to anything else.
- Every decision is logged: client email, time, IP, the exact text and time approved (or the note).

### Data

Schema (the same tables on SQLite and Postgres; timestamps stored as ISO-8601 UTC text and JSON as text on both, so queries stay portable):

- `staff` (id, email, name, role, created_at, disabled_at)
- `client` (id, name, email, timezone, created_at, archived_at)
- `assignment` (staff_id, client_id)
- `linkedin_connection` (client_id, member_urn, display_name, token_encrypted, expires_at, connected_at)
- `post` (id, client_id, text, status, scheduled_at, version, created_by, updated_by, created_at, updated_at, published_at, urn, url, error)
- `post_revision` (post_id, version, text, edited_by, edited_at)
- `approval_request` (id, client_id, token_hash, created_by, created_at, expires_at, locked_at)
- `approval_item` (request_id, post_id, text_hash, scheduled_at, kind: full|time_only, decision: pending|approved|changes_requested, note, decided_at, decided_ip)
- `approval_code` (request_id, code_hash, expires_at, attempts)
- `voice` (client_id, samples json, profile)
- `idea`, `swipe_item`, `metric_row`, `carousel_deck` — today's shapes plus `client_id` (swipe items may be agency-wide with `client_id` null)
- `asset` (hash, client_id, mime, bytes or storage key)
- `audit_log` (at, actor_type: staff|client|system, actor_id, client_id, action, detail json)
- `job` (id, post_id, run_at, locked_until, attempts, idempotency_key, last_error)

Every query that touches client data filters by `client_id` **and** checks the caller's assignment, in one shared helper, so a missed check is a code-review flag rather than a silent leak.

**Secrets at rest:** LinkedIn tokens are encrypted with a key from an environment variable (`DRAFTROOM_SECRET_KEY`). Losing the key means clients reconnect; the docs say so.

**Concurrency:** each save updates one row with a `version` check; a stale save gets "Someone else changed this post; reload" instead of overwriting. A light "Asha is editing" notice shows when another staff member has the post open.

### Publishing

A `job` row per approved post. The scheduler (Docker: the existing 60-second tick; Vercel: cron route) claims each due job with one conditional `UPDATE ... WHERE locked_until is null or locked_until < now RETURNING` (works on SQLite and Postgres), so two ticks or two instances can never take the same job. Existing "mark `publishing` before the LinkedIn call" stays. The idempotency key prevents a repeat after a crash.

### AI

Drafting, hooks, carousels and skills use the agency's API key and **the selected client's voice**. Usage (tokens, cost estimate) is recorded per client so the agency can see what each client costs.

### Solo mode and migration

- **Mode is fixed at install time** by `DRAFTROOM_MODE=solo|team` (default `solo`, so existing installs keep working). *Builder-check call.*
- **Solo:** one staff member (the owner) and exactly one client (the owner's own profile), auto-created on first run. Adding a second client is refused. The owner approves with an in-app **Approve** button that writes the same `approval_item` record and text+time hash as a client approval, so no SMTP is needed. `APP_PASSWORD` and the CLI-login AI engines stay available in solo only. *Builder-check call.*
- **Team:** staff can never approve, with no setting that changes this. Moving solo → team is a one-way step (set the env var, restart); the owner's client keeps its history and from then on approves by link like any other client. There is no team → solo path. *Builder-check call.*
- **First Admin (team):** `ADMIN_EMAIL` env var. Only that address can complete first sign-in; the app refuses team setup without it, so whoever reaches a fresh public URL first can't take it over. *Builder-check call.*
- **Service settings live in env vars, not the database:** SMTP, AI key, LinkedIn app client id/secret, `DRAFTROOM_SECRET_KEY`. The Settings screen shows their status (set / missing / working), never their values. Only client LinkedIn tokens are stored in the database, encrypted. *Builder-check call.*
- **Desktop:** uses SQLite like Docker, so it keeps getting every feature that works in solo mode. *Decided by the owner after the memory measurement.*
- **Claude Code workflow:** with the database as the source of truth, `data/*.json` is no longer read or written after import (the import renames the folder to `data/imported-<date>/` so nothing reads stale files). CLAUDE.md is updated to work through the app's API instead of editing JSON. `/publish-to-linkedin` stays a solo/JSON-install tool; in team mode the app's publish path is the only way out, and CLAUDE.md says so. *Builder-check call.*
- **Import:** on first start with the database, existing `data/*.json` and `data/carousel-assets/` are imported into the solo client. The JSON files are left untouched as a backup.
- The GitHub-Contents-API storage (`lib/store.ts` on Vercel) is retired for team installs; Vercel installs use a Postgres connection string.

### Screens (staff side)

- **Clients** list: each with pending approvals, next scheduled post, LinkedIn connection status (green / expires in N days / expired).
- **Client switcher** at the top of today's screens (Compose, Calendar, Queue, Ideas, Studio, Insights, Skills). Everything below it is scoped to that client.
- **Approvals** view across the ghostwriter's clients: waiting, overdue, changes requested.
- **Settings** (Admin): staff and assignments, AI key, SMTP, LinkedIn app credentials, secret key status.

## Phases

1. **Database underneath, nothing visible changes.** Schema, migrations, SQLite/Postgres, import from JSON, per-row saves.
2. **Staff logins and roles.** Email-link sign-in, Admin/Ghostwriter, assignments, audit log. Remove `APP_PASSWORD` for team installs.
3. **Clients and LinkedIn connections.** Client records, connect links, encrypted tokens, expiry reminders, client switcher.
4. **Client approval.** Send for approval, approval link + code page, decisions, reminders, overdue handling, hash re-check at publish.
5. **Publishing queue.** Job table, row locks, idempotency.
6. **Polish.** Per-client AI usage, "is editing" notice, docs (Docker-first setup, Vercel paid-plan note, LinkedIn app registration guide).

Each phase ships on its own and leaves solo use working.

## Left to the builder

- ORM and migration tool (Drizzle suggested), email-link auth library, SMTP library.
- Encryption scheme for tokens (authenticated encryption, e.g. AES-256-GCM).
- Exact email wording and the approval page's visual design, within the existing Draftroom look.
- How "is editing" presence is detected (polling is fine).
- Test strategy, with the approval rules, access checks and publish re-check covered first.
