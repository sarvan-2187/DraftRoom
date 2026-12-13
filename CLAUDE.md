# Draftroom

Home for every LinkedIn post: drafts, the schedule, and what was published.

## Where things live
- `data/posts.json` is the post database. Statuses: `draft` -> `approved` -> `publishing` -> `published` | `failed`.
- `.claude/skills/` holds 24 LinkedIn skills (symlinks into `skills-vendor/`, MIT, third-party). Run `npm run skills:index` after adding one.
- `data/carousel.json` is the carousel open in Studio; its pictures are in `data/carousel-assets/` (named by content hash). Template backgrounds ship in `public/carousel-bg/`.
- `app/` is the Next.js UI. `app/api/cron/publish` publishes approved posts that are due.
- `lib/ai.ts` picks the AI engine: API key, or the owner's `claude` / `codex` / `agy` / `copilot` / `opencode` / `grok` CLI login. Keep the CLI sandboxing (empty temp cwd, minimal env, tools off) when changing it.
- `desktop/` is the Electron shell. `npm run desktop` runs it; keep it low on memory (no extra processes, no hidden windows).

## Rules when working here
1. Never publish, and never set a post to `approved`, unless the user approved that exact text and time in this conversation.
2. Draft with `/li-post` or `/linkedin-post-writer`, then run `/li-human` or `/linkedin-humanizer` before showing the draft.
3. Add drafts to `data/posts.json` as `status: "draft"` with a UUID `id`, ISO `scheduledAt` (UTC) and `createdAt`/`updatedAt`. Show the user the exact text first.
4. To publish from Claude instead of the cron, use `/publish-to-linkedin`: `--dry-run`, show the payload, get a yes, then publish. Record the returned URL and URN on the post and set `published`.
5. Vendored skills are third-party code. Do not edit `skills-vendor/`; review changes before updating it.

## Voice
- `data/voice.json` holds `samples` (the author's real posts) and `profile`. When the user sends posts, append them to `samples` verbatim and regenerate `profile` from them. Read it before drafting anything, including inside `/li-post`, which asks for a voice file.

## Visuals through Claude Code
- If the Canva connector is available, use it for prompt-driven designs (carousels, posts, pamphlets, video) and give the user the edit link. Do not publish or share a design without being asked.
- Carousels ship as PDF document posts. The app's cron only publishes text posts.
- Styled Unicode (bold/italic letters) goes in at most a few words per post.

## Ideas, Library, Insights
- `data/ideas.json`, `data/swipe.json` and `data/metrics.json` are `{ "items": [...] }` lists edited by the UI. Read them before planning or auditing; edit them only when the user asks.
- Never approve or publish text containing `{{...}}` or `[add: ...]`.
- Engagement drafts (comments, replies, DMs) are for the user to post. Do not post them.
