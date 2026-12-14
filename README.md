<div align="center">

<a href="https://draftroom-rosy.vercel.app"><img src="docs/brand/banner.svg" alt="Draftroom: your LinkedIn, run from one place. Draft, plan, design, approve, publish." width="100%"></a>

Draft in your own voice, plan on a calendar, make carousels and visuals, approve every post, and let a cron publish it.
Run it as a **desktop app**, **self-host** it with Docker, or **deploy** it to Vercel. Drafting can use your existing **Claude, ChatGPT or Google login**, so no API key is required.

<p>
<a href="https://draftroom-rosy.vercel.app/download/mac"><b>macOS</b></a> &nbsp;·&nbsp;
<a href="https://draftroom-rosy.vercel.app/download/win"><b>Windows</b></a> &nbsp;·&nbsp;
<a href="https://draftroom-rosy.vercel.app/download/linux"><b>Linux</b></a> &nbsp;·&nbsp;
<a href="https://draftroom-rosy.vercel.app">Website</a> &nbsp;·&nbsp;
<a href="#quick-start-local">Run from source</a>
</p>

[![Latest release](https://img.shields.io/github/v/release/sarvan-2187/DraftRoom?style=for-the-badge&label=release&color=ff3d8b&labelColor=2a1660)](https://github.com/sarvan-2187/DraftRoom/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/sarvan-2187/DraftRoom/total?style=for-the-badge&color=ff7ab6&labelColor=2a1660)](https://github.com/sarvan-2187/DraftRoom/releases)
[![Desktop build](https://img.shields.io/github/actions/workflow/status/sarvan-2187/DraftRoom/desktop.yml?style=for-the-badge&label=desktop%20build&labelColor=2a1660)](https://github.com/sarvan-2187/DraftRoom/actions/workflows/desktop.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-fbf6ff?style=for-the-badge&labelColor=2a1660)](LICENSE)

![Next.js 14](https://img.shields.io/badge/Next.js-14-000?logo=nextdotjs&logoColor=fff)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=fff)
![Electron](https://img.shields.io/badge/Electron-desktop-47848f?logo=electron&logoColor=fff)
![Docker](https://img.shields.io/badge/Docker-self--host-2496ed?logo=docker&logoColor=fff)
![Vercel](https://img.shields.io/badge/Deploy-Vercel-000?logo=vercel&logoColor=fff)
![Claude](https://img.shields.io/badge/Powered%20by-Claude-d97757?logo=claude&logoColor=fff)
![Skills](https://img.shields.io/badge/LinkedIn%20skills-24-0a66c2)

<img src="docs/screenshots/composer.png" alt="Composer with formatting toolbar, LinkedIn preview and AI-tell check" width="880">

<sub>Screenshots use demo data.</sub>

</div>

---

## Why this exists

Most LinkedIn tools are SaaS you rent, trained on nobody's voice but the average of everyone's. This one is a repo you own:

- **It writes like you.** Paste your real posts once; every draft, carousel and caption is matched to them.
- **Nothing goes out unreviewed.** Drafts never publish. Only posts you explicitly approve, at the time you chose.
- **It's Claude-native.** 24 LinkedIn skills are installed for Claude Code, and the same Claude powers the app.
- **Bring your own AI login.** Self-hosted or on the desktop, drafting runs through an AI CLI you're already signed in to: Claude Code, Codex, Antigravity, Copilot, OpenCode or Grok Build. An API key also works.
- **One file holds everything.** On the desktop and in Docker your posts, voice, ideas and pictures live in a single SQLite file in `data/`. Nothing extra to run or pay for. On Vercel, point it at any Postgres database.

## What you can do

| | |
|---|---|
| **Write** | Draft from a raw idea, get 3 alternative hooks, format with bold/italic/serif/mono letters, check how "AI" it sounds, preview as it will look in the feed |
| **Plan** | Month calendar with drag-to-reschedule, weekly planner from your content pillars, an idea bank, and an "interview me" flow so you always have something true to say |
| **Create** | Carousels in a drag-and-drop editor (16 templates including 5 with ready-made backgrounds, 50+ graphics such as arrows, hand-drawn marks, icons and charts, your own photos, snapping, rotate and flip, undo) and export to PDF for document posts. Decks save to your data folder, so they follow you between browsers and the desktop app; images, video and pamphlets, each with an **Open in Canva** button |
| **Repurpose** | Turn an article link or pasted transcript into a post plus a 7-slide carousel |
| **Engage** | Draft three comment options for a post you paste in. You post them yourself |
| **Skills** | Run 22 of the 24 bundled LinkedIn skills right in the app: profile rewrites, DM notes, comment replies, hook breakdowns, a story-bank interview and more. Paste your text, follow up, copy the result or open it in Compose |
| **Learn** | Import LinkedIn's analytics export, see impressions, engagement rate and best weekday, then get a Claude post-mortem |
| **Publish** | Approve, then a Vercel cron publishes through LinkedIn's official Posts API. Or hit **Publish now** |

<table>
<tr>
<td width="50%"><img src="docs/screenshots/calendar.png" alt="Calendar"><br><sub><b>Calendar.</b> Drag a post to a new day; the time of day is kept.</sub></td>
<td width="50%"><img src="docs/screenshots/queue.png" alt="Queue"><br><sub><b>Queue.</b> The next post to go out up top, then drafts, approved, published and failed.</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/carousel.png" alt="Carousel studio"><br><sub><b>Studio.</b> Claude writes the slides; drag, resize and restyle anything on them; download a 1080×1350 PDF.</sub></td>
<td width="50%"><img src="docs/screenshots/insights.png" alt="Insights"><br><sub><b>Insights.</b> Bring your LinkedIn analytics export, see what works.</sub></td>
</tr>
<tr>
<td colspan="2"><img src="docs/screenshots/ideas.png" alt="Ideas" width="50%"><br><sub><b>Ideas.</b> Answer a few questions about your week; Claude turns them into post ideas.</sub></td>
</tr>
</table>

## How it works

```mermaid
flowchart LR
    A[Idea / interview / link] --> B[Claude drafts in your voice]
    B --> C[Edit + humanizer check]
    C --> D{You approve?}
    D -- no --> E[Stays a draft]
    D -- yes + time --> F[Approved]
    F --> G[Vercel cron or Publish now]
    G --> H[LinkedIn Posts API]
    H --> I[Published + URL]
    I --> J[Import analytics CSV]
    J --> K[Claude post-mortem]
    K --> A
```

| Layer | What it is |
|---|---|
| UI | Next.js 14 App Router, TypeScript (strict), plain CSS, [Geist](https://vercel.com/font) |
| Storage | SQLite (`data/draftroom.db`, Node's built-in `node:sqlite`) on the desktop and in Docker; Postgres via `DATABASE_URL` on Vercel or anywhere else |
| AI | One of: Anthropic API key, or your login through the `claude`, `codex`, `agy`, `copilot`, `opencode` or `grok` CLI (`lib/ai.ts`) |
| Media | [Replicate](https://replicate.com) for image and video (Anthropic models don't generate media) |
| Publishing | LinkedIn Posts API (`w_member_social`) from a Vercel Cron route, or the built-in scheduler when self-hosted |
| Skills | 24 vendored LinkedIn skills in `.claude/skills` for Claude Code |

## Safety model

<img src="docs/brand/banner-approval.svg" alt="Draft, then you approve this text at this time, then it publishes on time, once. Nothing posts without your yes." width="100%">

This app can post to a real account, so the defaults are strict.

- **Approval gate.** Only `approved` posts with a past time are published. Drafts never are.
- **No half-written posts.** Text containing `{{placeholders}}` or `[add: …]` can't be approved or published. The cron marks it failed instead of posting it.
- **No double posting.** A post is marked `publishing` and saved *before* the API call, so a crash can't repeat it.
- **Fail-closed access.** In production the app returns 503 until `APP_PASSWORD` is set, and 10 wrong passwords from one IP in 15 minutes locks that IP out. The cron route needs `CRON_SECRET`.
- **Safe link fetching.** Repurpose only fetches public `https` pages and rejects private, local and cloud-metadata addresses.
- **No auto-engagement.** Comments, replies and DMs are drafted for you to post. The app never does it, because that's how accounts get restricted.

## Three ways to run it

| | Best for | AI engine | Publishing |
|---|---|---|---|
| [**Desktop app**](#desktop-app) | Just you, on your own computer | Your AI CLI login (Claude, Codex, Copilot and others), or an API key | Built-in scheduler, while the app runs (it sits in the tray) |
| [**Docker**](#self-host-with-docker) | An always-on home server or VPS | Your Claude or ChatGPT login, or an API key | Built-in scheduler, every minute |
| [**Vercel**](#deploy-on-vercel) | Zero servers | API key only (no CLI on serverless) | Vercel Cron (daily on the free plan) |

## Quick start (local)

```bash
git clone https://github.com/sarvan-2187/DraftRoom.git
cd DraftRoom
npm install
cp .env.example .env.local     # every key is optional locally
npm run dev                    # http://localhost:3000
```

Locally, everything is saved to `data/draftroom.db` (SQLite). `npm test` runs the data tests against both SQLite and an in-memory Postgres. For drafting, carousels, pamphlets, hooks and audits, either sign in to one of the AI CLIs (see [Use your own AI login](#use-your-own-ai-login)) or add `ANTHROPIC_API_KEY`.

On first launch a short tour points at the five things to set up: AI engine, voice samples, a first draft, a scheduled post and LinkedIn. Each step ticks off when you actually do it, and **Setup → Replay tour** brings it back.

## Deploy on Vercel

1. **Import** this repo at [vercel.com/new](https://vercel.com/new). The framework is auto-detected.
2. **Add environment variables** (below). `APP_PASSWORD` and `CRON_SECRET` are required.
3. **Deploy**, open the URL, sign in with any username and your `APP_PASSWORD`, then check the **Setup** tab.

`vercel.json` already sets the cron. Vercel has no disk that survives between requests, so it needs a Postgres database: add one from the Vercel Marketplace (Neon, Supabase and others have free tiers) and set `DATABASE_URL`. Without it, every page that loads data says `Storage not configured`.

**Upgrading an older Vercel install** that saved posts to GitHub: keep `GITHUB_TOKEN` and `GITHUB_REPO` set for the first deploy. On first start Draftroom copies `posts.json`, voice, ideas, swipe, metrics, settings and the carousel into the database, once. After that you can remove both variables.

### Environment variables

| Variable | Required | Purpose |
|---|:---:|---|
| `APP_PASSWORD` | yes | Password for the whole UI (HTTP Basic, any username) |
| `CRON_SECRET` | yes | Authorizes `/api/cron/publish`; Vercel sends it as a Bearer token |
| `DATABASE_URL` | Vercel | Postgres connection string. Leave empty on the desktop and in Docker to use SQLite |
| `GITHUB_TOKEN` | upgrade only | Read access to an older install's data repo, for the one-time import. Remove afterwards |
| `GITHUB_REPO` | upgrade only | `owner/repo` of that data repo |
| `GITHUB_BRANCH` | no | Branch to import from (default `main`) |
| `GITHUB_DATA_PATH` | no | Path of the old `posts.json` (default `data/posts.json`) |
| `LINKEDIN_ACCESS_TOKEN` | to publish | See below. Expires in about 60 days |
| `LINKEDIN_PERSON_URN` | no | Looked up from the token if empty |
| `LINKEDIN_VERSION` | no | LinkedIn API version header (default `202610`) |
| `DATA_DIR` | no | Folder for the SQLite file and pictures (default `./data`; `/app/data` in Docker) |
| `DISABLE_SCHEDULER` | no | `1` turns off the built-in scheduler (self-host) |
| `DOMAIN` | https profile | Public domain for Caddy |
| `AI_PROVIDER` | no | `auto` (default), `api`, `claude`, `codex`, `agy`, `copilot`, `opencode` or `grok`. The Setup tab overrides it |
| `ANTHROPIC_API_KEY` | for AI on Vercel | The `api` engine. The only one that works on Vercel |
| `ANTHROPIC_MODEL` | no | Default `claude-sonnet-5-5` |
| `CLAUDE_CODE_OAUTH_TOKEN` | no | Your Claude login for Docker, from `claude setup-token` |
| `CLAUDE_CLI_MODEL` / `CODEX_CLI_MODEL` / `AGY_CLI_MODEL` | no | Model per CLI; empty uses the CLI's own default |
| `CLAUDE_BIN` / `CODEX_BIN` / `AGY_BIN` | no | Full path to a CLI that isn't on `PATH` |
| `AI_CLI_TIMEOUT_MS` | no | Per-request limit for CLI engines (default 180000) |
| `REPLICATE_API_TOKEN` | for media | Image and video generation |
| `REPLICATE_IMAGE_MODEL` / `REPLICATE_VIDEO_MODEL` | no | Model slugs. Defaults are unverified guesses, so check Replicate's current catalogue |
| `REPLICATE_IMAGE_INPUT` / `REPLICATE_VIDEO_INPUT` | no | JSON merged into the model input |

### Get a LinkedIn token

1. Create an app at [linkedin.com/developers](https://www.linkedin.com/developers/apps) with **Share on LinkedIn** (`w_member_social`) and **Sign In with LinkedIn using OpenID Connect**.
2. Authorize with the vendored publisher: `python3 skills-vendor/publish-to-linkedin/scripts/linkedin.py auth`. Full steps are in `skills-vendor/publish-to-linkedin/docs/installation.md`.
3. Put the token in `LINKEDIN_ACCESS_TOKEN`. When it expires (about 60 days), scheduled posts fail and the Setup tab shows it. Re-authorize and replace it.

## Use your own AI login

When Draftroom runs on a machine you control (desktop, Docker, or `npm start`), it can draft through an AI CLI you're already signed in to, billed to that subscription instead of an API key. Pick the engine in **Setup → AI engine** and press **Test**.

| Engine | Sign in once with | Runs as |
|---|---|---|
| **Claude login** | `claude` (Claude Code), then sign in | `claude -p` with tools, MCP and settings turned off |
| **ChatGPT login** | `codex login` (`--device-auth` on a server) | `codex exec --sandbox read-only --ephemeral` |
| **Google login** | `agy` (Antigravity CLI), then sign in | `agy -p --output-format json` |
| **GitHub login** *(experimental)* | `copilot login`, or `COPILOT_GITHUB_TOKEN` | `copilot -p -s` with shell, write, url and memory tools denied |
| **OpenCode** *(experimental)* | `opencode auth login` (any provider OpenCode supports) | `opencode run --format json` with a deny-all permission config |
| **xAI login** *(experimental)* | `grok login`, or `XAI_API_KEY`. Cursor CLI users: `cursor-agent update --channel grok` | `grok -p --output-format json` with terminal, edit and web tools disallowed |
| **API key** | `ANTHROPIC_API_KEY` | Anthropic Messages API |

**Automatic** picks the API key if it's set, otherwise the first signed-in CLI, in the order shown above.

The three experimental engines were built from each CLI's published headless docs and tested against stand-ins, not the real CLIs. Their flags are new and still changing; if one fails, the Test button shows the CLI's own error. Cursor's CLI became Grok Build in late 2026, so it is the `grok` engine here.

How it's kept contained:
- Each run starts in an empty temporary folder, so the agent has no project files to read.
- The CLI gets a minimal environment. Your LinkedIn token, GitHub token, `APP_PASSWORD` and API keys are never passed to it. `ANTHROPIC_API_KEY` is held back on purpose, because with it set Claude Code would bill the key instead of your login.
- At most two CLI runs at a time. A run that passes the timeout is killed along with any processes it started.

Things to know before relying on it:
- **These are agents, not plain APIs.** Each request starts a CLI process (a few seconds of overhead) and counts against your plan's usage limits, not pay-per-token.
- **Tool lockdown differs.** Claude's tools are switched off entirely. Codex runs in its read-only sandbox. Antigravity has no "no tools" flag, so Draftroom relies on headless mode refusing tools that need approval, plus the empty folder. Copilot gets no `--allow-*` flags (so approvals are refused) and an explicit deny list. OpenCode and Grok get deny rules whose exact coverage depends on the CLI version. If you paste untrusted text (like a fetched article into Repurpose), Claude is the most locked-down choice.
- **Personal use.** Using your own subscription for your own posts fits how these CLIs are meant to be used. Don't put a Draftroom instance that uses your login in front of other people. Check each provider's terms if you're unsure.
- **Copilot and `GITHUB_TOKEN`:** `GITHUB_TOKEN` is only for importing an older install's data and is never passed to any CLI. Use `copilot login` or `COPILOT_GITHUB_TOKEN`.
- **Antigravity in Docker:** its login lives in your OS keyring, which a container can't reach. Use it from the desktop app or a plain `npm start` on your machine instead.

## Desktop app

<a href="https://draftroom-rosy.vercel.app#download"><img src="docs/brand/banner-download.svg" alt="Get the desktop app for macOS, Windows and Linux. Free; your posts stay on your computer." width="100%"></a>

Draftroom as a normal app for macOS, Windows and Linux. It runs the same server on `127.0.0.1` inside the app. Your data stays in your user folder, and it uses the AI logins already on your computer.

```bash
npm run desktop          # run it from source
npm run desktop:dist     # build an installer for this OS into desktop/release/
```

Installers for all three systems: run the **Desktop app** workflow from the Actions tab (or push a tag like `v0.1.0`). Download the `.dmg`, `.exe` or `.AppImage` from the run's artifacts.

| | |
|---|---|
| **Sign-in** | None. The app generates a random password each launch and signs its own requests, and the server only listens on `127.0.0.1` |
| **Settings** | Tray menu → *Settings file*: put `LINKEDIN_ACCESS_TOKEN` and any keys in `draftroom.env` (created `chmod 600`), then *Restart server* |
| **Data** | Tray menu → *Open data folder*. One SQLite file, `draftroom.db`. Older JSON files are imported on first launch and moved to `imported-<date>/` |
| **Scheduling** | Closing the window keeps Draftroom in the tray, so approved posts still go out on time. Turn on *Start at login* to keep it running after reboots. A post that came due while the computer was asleep goes out within a minute of waking |
| **PDFs** | Carousel and pamphlet *Download PDF* saves straight to a file at the exact page size |
| **Links** | LinkedIn, Canva and other links open in your normal browser |

**Low memory by design:**
- No GPU process.
- The server runs inside the app's main process instead of a second Node runtime.
- Closing the window destroys it instead of hiding it.
- Capped JavaScript heaps.

Measured on the packaged Linux build: about **290 MB** with the window open and about **225 MB** in the tray (PSS, which doesn't double-count shared pages). macOS and Windows will differ a little. Set `DRAFTROOM_SERVER_PROCESS=1` to run the server as a separate process instead, which isolates it but adds about 20 MB.

The builds are **unsigned**. On macOS, right-click the app and choose Open the first time. On Windows, choose More info → Run anyway. Signing needs an Apple Developer ID or a Windows code-signing certificate added to the workflow.

## Landing page

`site/` is the public landing page: plain HTML, CSS and JS, hosted as its own Vercel project. It never needs editing for a new version.

- `site/api/releases` reads this repo's releases. The page shows the version, the "New in" notes, sizes and earlier versions, and offers the installer for the visitor's system. Responses are cached for 2 minutes, so a new release appears within about 2 minutes of its installers being attached.
- Downloads go straight to GitHub's release files; installers never pass through Vercel.
- `/download/mac`, `/download/win`, `/download/linux`, `/download/deb`, `/download/zip` and `/download/sums` always point at the newest file. Use them in posts and docs.
- A release only appears once its installers are attached.

**Set it up once:** in Vercel, **Add New → Project**, import this repo, set **Root Directory** to `site` and **Framework Preset** to *Other*, and deploy. Nothing else is needed while the repo is public. Optional variables:

| Variable | When |
|---|---|
| `GITHUB_TOKEN` | The repo is private (fine-grained, this repo only, **Contents: Read-only**). Downloads then go through `site/api/download`, which hands out GitHub's short-lived link. A token also lifts GitHub's limit of 60 unauthenticated reads an hour |
| `RELEASES_REPO` | Releases live in another repo. Default `sarvan-2187/DraftRoom` |

## Self-host with Docker

Runs anywhere Docker does: a VPS, a home server, a Raspberry Pi 5. No Vercel, no GitHub token, no database server.

```bash
git clone https://github.com/sarvan-2187/DraftRoom.git && cd DraftRoom
cp .env.example .env          # set APP_PASSWORD (required) plus any keys you want
docker compose up -d          # http://localhost:3000
```

| What | How it works self-hosted |
|---|---|
| **Storage** | One SQLite file, `draftroom.db`, in the `draftroom-data` Docker volume (`/app/data`). JSON files from an older version are imported on first start. Set `DATABASE_URL` to use Postgres instead |
| **Scheduling** | A built-in scheduler checks every minute and publishes approved posts whose time has come. No cron needed, and timing is minute-accurate (Vercel's free plan is daily). Set `DISABLE_SCHEDULER=1` to turn it off |
| **HTTPS** | The app listens on `127.0.0.1:3000` only. For a public domain, set `DOMAIN=you.example.com` in `.env` and run `docker compose --profile https up -d`: Caddy gets and renews a certificate for you. Point DNS at the host and open ports 80 and 443 first |
| **AI login** | The image includes the `claude` and `codex` CLIs. Sign in once with `docker compose exec -it app claude` or `docker compose exec -it app codex login --device-auth`. The logins are kept in the `claude-login` and `codex-login` volumes. Or set `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token` on your own machine) in `.env`. Build with `AI_CLIS=` (empty) for a smaller, API-key-only image |
| **Health** | `GET /api/health` (no password) for uptime monitors; the image has a built-in `HEALTHCHECK` |
| **Updates** | `git pull && docker compose up -d --build`. Your data volume is kept |
| **Backup** | `docker compose cp app:/app/data ./backup` copies the database and its `-wal` file together. Back up while the app is idle, or stop it first for a guaranteed-consistent copy |

Behind your own reverse proxy instead of Caddy? Make it set `X-Forwarded-For` itself and don't expose port 3000 directly. The password throttle (10 wrong tries per IP per 15 minutes, then 429) trusts that header. Without Docker: `npm ci && npm run build && npm start` (the scheduler runs in production mode).

## Use it with Claude Code

Open the repo in Claude Code. `CLAUDE.md` tells Claude the rules: draft, humanize, show you the exact text, and never approve or publish without your yes.

```text
> Plan my week from my idea bank, 3 posts, mornings.
> Draft a post about the pricing mistake in my idea bank, in my voice.
> Turn this blog post into a carousel.   (paste the link)
> Here are 8 of my past posts, build my voice profile.
> Audit my last quarter from my Insights data.
```

<details>
<summary><b>The 24 installed skills</b></summary>

| Pack | Skills |
|---|---|
| **`li-*`** by Jake Schincariol | `li-post` `li-carousel` `li-plan` `li-comment` `li-reply` `li-dm` `li-inbox` `li-profile` `li-audit` `li-repurpose` `li-human` |
| **`linkedin-skills`** by Sergey Bulaev | `linkedin-post-writer` `linkedin-humanizer` `linkedin-content-planner` `linkedin-interviewer` `linkedin-repurposer` `linkedin-hook-extractor` `linkedin-comment-drafter` `linkedin-reply-handler` `linkedin-thread-monitor` `linkedin-engager-analytics` `linkedin-profile-optimizer` `linkedin-employee-advocacy` |
| **Publisher** by Aitor | `publish-to-linkedin` (official LinkedIn API, Python standard library only) |

They're vendored unmodified in `skills-vendor/` under their own MIT licences.

**Running them in the app (Skills tab).**
- 22 skills have a **Run** button. Draftroom sends the skill's own instructions, plus its reference files up to about 40 KB, to your AI engine together with your voice notes, and you can follow up in the same thread.
- The engine gets no tools. Steps that fetch a URL, call Apify or Publora, run a script or post to LinkedIn are skipped. You paste the text instead, and you post the result yourself.
- `linkedin-thread-monitor` (needs live LinkedIn data) and `publish-to-linkedin` (the Queue already publishes) are marked **Claude Code only**.
</details>

## Project layout

```text
app/
  ui/                 Dashboard, Composer, Calendar, Ideas, Studio, Insights, Voice, Library, Engage
  api/
    posts/            CRUD + publish-now
    cron/publish/     Vercel cron target
    ai/[task]/        ideas, plan, repurpose, hooks, comments, audit
    studio/           carousel + pamphlet copy, image/video jobs
    voice/            samples + profile
    data/[name]/      ideas, swipe, metrics lists
lib/                  ai (engines), db/ (SQLite + Postgres, migrations, import), posts, voice, lists, settings, carousel, linkedin, publish, unicode, humanize, csv, fetchText, replicate
desktop/              Electron shell: main.cjs, preload.cjs, installer config
data/                 draftroom.db (SQLite; ignored by git), imported-<date>/ (old JSON files after the one-time import)
tests/                vitest: every data test runs on SQLite and Postgres (PGlite)
.claude/skills/       24 LinkedIn skills (symlinks into skills-vendor/)
skills-vendor/        the three skill packs, untouched
middleware.ts         password gate + brute-force throttle
instrumentation*.ts   self-hosted scheduler
vercel.json           cron + ignoreCommand
Dockerfile, docker-compose.yml, Caddyfile   self-hosting
.github/workflows/desktop.yml               macOS, Windows and Linux installers
```

## Honest limits

- **Cron timing on Vercel.** `vercel.json` runs the publisher **once a day at 13:00 UTC** because Vercel's free plan only allows daily crons. For near-exact timing change it to `*/15 * * * *` on a paid plan, or self-host, where the scheduler ticks every minute. **Publish now** always works immediately.
- **No stats from LinkedIn.** Its API doesn't let apps read your post analytics, so Insights is import-based. CSV columns are matched by keyword because I couldn't verify LinkedIn's exact export headers; if an import finds nothing, make sure the header row contains "Impressions".
- **Text posts only.** The cron publishes text. Carousels are PDFs you upload as document posts, and images and video are downloaded and attached by hand (or through Claude Code with the publisher skill).
- **Styled letters cost accessibility.** Bold/italic letters are Unicode math characters. Screen readers spell them out and search can't index them, so use them for a few words, not whole posts.
- **The "sounds human?" score is a heuristic**, ported from the `li-human` skill. It is not a real AI detector.
- **Canva has no public prompt-to-design API** for personal accounts. The button opens Canva's template search and copies your prompt; fully prompt-driven designs happen through Claude Code with the Canva connector.
- **The desktop app only publishes while it's running.** It's a local app, not a server. If your laptop is off at 9:00, the post goes out when it's next on. For truly hands-off scheduling, use Docker on an always-on machine or Vercel.
- **Desktop builds are unsigned and only the Linux build was tested.** The macOS and Windows installers come from the CI workflow and haven't been run on those systems yet.
- **Electron has a memory floor.** About 225 MB in the tray is near the minimum for Chromium plus a Node server. Getting well below that would mean rewriting the shell around the OS webview (Tauri), which is a bigger change than this.
- **In-app skills are the text half of each skill.** Where a skill would fetch a post, scrape engagers or run its checker script, the app works from what you paste instead. In Claude Code, with keys set, those steps run for real.
- **Single-user for now.** One password, one LinkedIn profile. Posts save one at a time (two tabs editing the same post get a "Someone else changed this post" message instead of overwriting), but the idea, swipe and metrics lists still save whole. Agency support is designed in `docs/superpowers/specs/` and not built yet.

## Credits

- LinkedIn skills: [`sergebulaev/linkedin-skills`](https://github.com/sergebulaev/linkedin-skills), [`Jakeschincariol/linkedin-agent-skill`](https://github.com/Jakeschincariol/linkedin-agent-skill) and [`aaitor/skill-publish-to-linkedin`](https://github.com/aaitor/skill-publish-to-linkedin), all MIT.
- Typeface: [Geist](https://vercel.com/font) by Vercel.
- The human-score checks are a TypeScript port of the five-check panel in `li-human`.

## License

[MIT](LICENSE). The vendored skills in `skills-vendor/` keep their own MIT licenses and copyright notices.

<a href="https://draftroom-rosy.vercel.app"><img src="docs/brand/banner-footer.svg" alt="Draftroom: write like you, post when you say." width="100%"></a>

<div align="center"><sub>Built with Claude Code. Not affiliated with or endorsed by LinkedIn.</sub></div>
