# Draftroom

Home for every LinkedIn post: drafts, the schedule, and what was published.

## Where things live
- Posts, voice, ideas, swipe, metrics, settings, the Studio carousel and its pictures live in the database: `data/draftroom.db` (SQLite) on the desktop and in Docker, or Postgres when `DATABASE_URL` is set (`lib/db/`). Old JSON files are archived in `data/imported-*/`; don't edit them, nothing reads them. Post statuses: `draft` -> `approved` -> `publishing` -> `published` | `failed`.
- `.claude/skills/` holds 24 LinkedIn skills (symlinks into `skills-vendor/`, MIT, third-party). Run `npm run skills:index` after adding one.
- Studio's carousel and its pictures (named by content hash) are in the database too. Template backgrounds ship in `public/carousel-bg/`.
- `app/` is the Next.js UI. `app/api/cron/publish` publishes approved posts that are due.
- `lib/ai.ts` picks the AI engine: API key, or the owner's `claude` / `codex` / `agy` / `copilot` / `opencode` / `grok` CLI login. Keep the CLI sandboxing (empty temp cwd, minimal env, tools off) when changing it.
- `desktop/` is the Electron shell. `npm run desktop` runs it; keep it low on memory (no extra processes, no hidden windows).

## Rules when working here
1. Never publish, and never set a post to `approved`, unless the user approved that exact text and time in this conversation.
2. Draft with `/li-post` or `/linkedin-post-writer`, then run `/li-human` or `/linkedin-humanizer` before showing the draft.
3. Show the user the exact text first, then add the draft through the running app: `POST /api/posts` with `{ "text", "scheduledAt" }` (ISO, UTC). It is created as `draft`. Read posts with `GET /api/posts`. Never write to the database file directly.
4. To publish a post that is in the app, show the exact text, get a yes, then call `POST /api/posts/<id>/publish`. It claims the post first, so the cron can't send it twice, and records the URL. Use `/publish-to-linkedin` (`--dry-run`, show the payload, get a yes, then publish) only for content that is not a post in the app, such as an image or document post or a comment; if it matches an approved post, move that post back to draft first so the cron doesn't publish it again.
5. Vendored skills are third-party code. Do not edit `skills-vendor/`; review changes before updating it.

## Voice
- The voice (`samples`, the author's real posts, and `profile`) is at `GET /api/voice`; save it with `PUT /api/voice`. When the user sends posts, append them to `samples` verbatim and regenerate `profile` from them. Read it before drafting anything, including inside `/li-post`, which asks for a voice file.

## Visuals through Claude Code
- If the Canva connector is available, use it for prompt-driven designs (carousels, posts, pamphlets, video) and give the user the edit link. Do not publish or share a design without being asked.
- Carousels ship as PDF document posts. The app's cron only publishes text posts.
- Styled Unicode (bold/italic letters) goes in at most a few words per post.

## Ideas, Library, Insights
- The ideas, swipe and metrics lists are `{ "items": [...] }` at `GET /api/data/<ideas|swipe|metrics>` (save with `PUT`), edited by the UI. Read them before planning or auditing; edit them only when the user asks.
- Never approve or publish text containing `{{...}}` or `[add: ...]`.
- Engagement drafts (comments, replies, DMs) are for the user to post. Do not post them.
