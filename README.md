<div align="center">

# ▲ Claude LinkedIn OS

**Your LinkedIn, run from one place.**
Draft in your own voice, plan on a calendar, make carousels and visuals, approve every post, and let a cron publish it.

![Next.js 14](https://img.shields.io/badge/Next.js-14-000?logo=nextdotjs&logoColor=fff)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=fff)
![Vercel](https://img.shields.io/badge/Deploy-Vercel-000?logo=vercel&logoColor=fff)
![Claude](https://img.shields.io/badge/Powered%20by-Claude-d97757)
![Skills](https://img.shields.io/badge/LinkedIn%20skills-24-0a66c2)
![Font](https://img.shields.io/badge/Type-Geist-000)

<img src="docs/screenshots/composer.png" alt="Composer with formatting toolbar, LinkedIn preview and AI-tell check" width="880">

<sub>Screenshots use demo data.</sub>

</div>

---

## Why this exists

Most LinkedIn tools are SaaS you rent, trained on nobody's voice but the average of everyone's. This one is a repo you own:

- **It writes like you.** Paste your real posts once; every draft, carousel and caption is matched to them.
- **Nothing goes out unreviewed.** Drafts never publish. Only posts you explicitly approve, at the time you chose.
- **It's Claude-native.** 24 LinkedIn skills are installed for Claude Code, and the same Claude powers the web UI.
- **The repo is the database.** Posts, ideas and metrics are JSON files in git. No external database to run or pay for.

## What you can do

| | |
|---|---|
| **Write** | Draft from a raw idea, get 3 alternative hooks, format with bold/italic/serif/mono letters, check how "AI" it sounds, preview as it will look in the feed |
| **Plan** | Month calendar with drag-to-reschedule, weekly planner from your content pillars, an idea bank, and an "interview me" flow so you always have something true to say |
| **Create** | Carousels (PDF for document posts), images, video, and pamphlets, each with an **Open in Canva** button |
| **Repurpose** | Turn an article link or pasted transcript into a post plus a 7-slide carousel |
| **Engage** | Draft three comment options for a post you paste in. You post them yourself |
| **Learn** | Import LinkedIn's analytics export, see impressions, engagement rate and best weekday, then get a Claude post-mortem |
| **Publish** | Approve, then a Vercel cron publishes through LinkedIn's official Posts API. Or hit **Publish now** |

<table>
<tr>
<td width="50%"><img src="docs/screenshots/calendar.png" alt="Calendar"><br><sub><b>Calendar.</b> Drag a post to a new day; the time of day is kept.</sub></td>
<td width="50%"><img src="docs/screenshots/queue.png" alt="Queue"><br><sub><b>Queue.</b> Draft, approved, published and failed, with a 14-day strip.</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/carousel.png" alt="Carousel studio"><br><sub><b>Studio.</b> Claude writes the slides; edit any of them; download a 1080×1350 PDF.</sub></td>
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
| Storage | JSON files in `data/`: a local volume when self-hosted, the GitHub Contents API on Vercel |
| AI | Anthropic Messages API for drafting, planning, repurposing and audits |
| Media | [Replicate](https://replicate.com) for image and video (Anthropic models don't generate media) |
| Publishing | LinkedIn Posts API (`w_member_social`) from a Vercel Cron route, or the built-in scheduler when self-hosted |
| Skills | 24 vendored LinkedIn skills in `.claude/skills` for Claude Code |

## Safety model

This app can post to a real account, so the defaults are strict.

- **Approval gate.** Only `approved` posts with a past time are published. Drafts never are.
- **No half-written posts.** Text containing `{{placeholders}}` or `[add: …]` can't be approved or published. The cron marks it failed instead of posting it.
- **No double posting.** A post is marked `publishing` and saved *before* the API call, so a crash can't repeat it.
- **Fail-closed access.** In production the app returns 503 until `APP_PASSWORD` is set, and 10 wrong passwords from one IP in 15 minutes locks that IP out. The cron route needs `CRON_SECRET`.
- **Safe link fetching.** Repurpose only fetches public `https` pages and rejects private, local and cloud-metadata addresses.
- **No auto-engagement.** Comments, replies and DMs are drafted for you to post. The app never does it, because that's how accounts get restricted.

## Quick start (local)

```bash
git clone https://github.com/sarvan-2187/cool-octocat.git
cd cool-octocat
npm install
cp .env.example .env.local     # every key is optional locally
npm run dev                    # http://localhost:3000
```

Locally, posts are saved to `data/posts.json`. Add `ANTHROPIC_API_KEY` to turn on drafting, carousels, pamphlets, hooks and audits.

## Deploy on Vercel

1. **Import** this repo at [vercel.com/new](https://vercel.com/new). The framework is auto-detected.
2. **Add environment variables** (below). `APP_PASSWORD` and `CRON_SECRET` are required.
3. **Deploy**, open the URL, sign in with any username and your `APP_PASSWORD`, then check the **Setup** tab.

`vercel.json` already sets the cron and an `ignoreCommand`, so data-only commits (posts saved to git) don't trigger redeploys.

### Environment variables

| Variable | Required | Purpose |
|---|:---:|---|
| `APP_PASSWORD` | yes | Password for the whole UI (HTTP Basic, any username) |
| `CRON_SECRET` | yes | Authorizes `/api/cron/publish`; Vercel sends it as a Bearer token |
| `GITHUB_TOKEN` | Vercel | Fine-grained token, **Contents: read & write on this repo only**. Not needed when self-hosting |
| `GITHUB_REPO` | Vercel | `owner/repo`, e.g. `sarvan-2187/cool-octocat` |
| `GITHUB_BRANCH` | no | Branch to save data on (default `main`) |
| `GITHUB_DATA_PATH` | no | Path of `posts.json`; other data files sit beside it (default `data/posts.json`) |
| `LINKEDIN_ACCESS_TOKEN` | to publish | See below. Expires in about 60 days |
| `LINKEDIN_PERSON_URN` | no | Looked up from the token if empty |
| `LINKEDIN_VERSION` | no | LinkedIn API version header (default `202610`) |
| `DATA_DIR` | no | Where JSON data lives when not using GitHub storage (default `./data`; `/app/data` in Docker) |
| `DISABLE_SCHEDULER` | no | `1` turns off the built-in scheduler (self-host) |
| `DOMAIN` | https profile | Public domain for Caddy |
| `ANTHROPIC_API_KEY` | for AI | Drafting, carousels, pamphlets, hooks, ideas, audits |
| `ANTHROPIC_MODEL` | no | Default `claude-sonnet-5-5` |
| `REPLICATE_API_TOKEN` | for media | Image and video generation |
| `REPLICATE_IMAGE_MODEL` / `REPLICATE_VIDEO_MODEL` | no | Model slugs. Defaults are unverified guesses, so check Replicate's current catalogue |
| `REPLICATE_IMAGE_INPUT` / `REPLICATE_VIDEO_INPUT` | no | JSON merged into the model input |

### Get a LinkedIn token

1. Create an app at [linkedin.com/developers](https://www.linkedin.com/developers/apps) with **Share on LinkedIn** (`w_member_social`) and **Sign In with LinkedIn using OpenID Connect**.
2. Authorize with the vendored publisher: `python3 skills-vendor/publish-to-linkedin/scripts/linkedin.py auth`. Full steps are in `skills-vendor/publish-to-linkedin/docs/installation.md`.
3. Put the token in `LINKEDIN_ACCESS_TOKEN`. When it expires (about 60 days), scheduled posts fail and the Setup tab shows it. Re-authorize and replace it.

## Self-host with Docker

Runs anywhere Docker does: a VPS, a home server, a Raspberry Pi 5. No Vercel, no GitHub token, no database.

```bash
git clone https://github.com/sarvan-2187/cool-octocat.git && cd cool-octocat
cp .env.example .env          # set APP_PASSWORD (required) plus any keys you want
docker compose up -d          # http://localhost:3000
```

| What | How it works self-hosted |
|---|---|
| **Storage** | Posts, ideas, voice and metrics are plain JSON in the `linkedin-data` Docker volume (`/app/data`). Leave `GITHUB_TOKEN` unset |
| **Scheduling** | A built-in scheduler checks every minute and publishes approved posts whose time has come. No cron needed, and timing is minute-accurate (Vercel's free plan is daily). Set `DISABLE_SCHEDULER=1` to turn it off |
| **HTTPS** | The app listens on `127.0.0.1:3000` only. For a public domain, set `DOMAIN=you.example.com` in `.env` and run `docker compose --profile https up -d`: Caddy gets and renews a certificate for you. Point DNS at the host and open ports 80 and 443 first |
| **Health** | `GET /api/health` (no password) for uptime monitors; the image has a built-in `HEALTHCHECK` |
| **Updates** | `git pull && docker compose up -d --build`. Your data volume is kept |
| **Backup** | `docker compose cp app:/app/data ./backup`. It's plain JSON, so you can also `git init` the backup folder |

Behind your own reverse proxy instead of Caddy? Make it set `X-Forwarded-For` itself and don't expose port 3000 directly. The password throttle (10 wrong tries per IP per 15 minutes, then 429) trusts that header. Without Docker: `npm ci && npm run build && npm start` (the scheduler runs in production mode).

## Use it with Claude Code

Open the repo in Claude Code. `CLAUDE.md` tells Claude the rules: draft, humanize, show you the exact text, and never approve or publish without your yes.

```text
> Plan my week from my idea bank, 3 posts, mornings.
> Draft a post about the pricing mistake in ideas.json, in my voice.
> Turn this blog post into a carousel.   (paste the link)
> Here are 8 of my past posts, build my voice profile.
> Audit my last quarter from metrics.json.
```

<details>
<summary><b>The 24 installed skills</b></summary>

| Pack | Skills |
|---|---|
| **`li-*`** by Jake Schincariol | `li-post` `li-carousel` `li-plan` `li-comment` `li-reply` `li-dm` `li-inbox` `li-profile` `li-audit` `li-repurpose` `li-human` |
| **`linkedin-skills`** by Sergey Bulaev | `linkedin-post-writer` `linkedin-humanizer` `linkedin-content-planner` `linkedin-interviewer` `linkedin-repurposer` `linkedin-hook-extractor` `linkedin-comment-drafter` `linkedin-reply-handler` `linkedin-thread-monitor` `linkedin-engager-analytics` `linkedin-profile-optimizer` `linkedin-employee-advocacy` |
| **Publisher** by Aitor | `publish-to-linkedin` (official LinkedIn API, Python standard library only) |

They're vendored unmodified in `skills-vendor/` under their own MIT licences. Some `linkedin-skills` features call Publora or Apify and need those keys; the web app doesn't.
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
lib/                  store, linkedin, publish, unicode, humanize, csv, fetchText, replicate, claude
data/                 posts.json (+ voice / ideas / swipe / metrics once you use them)
.claude/skills/       24 LinkedIn skills (symlinks into skills-vendor/)
skills-vendor/        the three skill packs, untouched
middleware.ts         password gate + brute-force throttle
instrumentation*.ts   self-hosted scheduler
vercel.json           cron + ignoreCommand
Dockerfile, docker-compose.yml, Caddyfile   self-hosting
```

## Honest limits

- **Cron timing on Vercel.** `vercel.json` runs the publisher **once a day at 13:00 UTC** because Vercel's free plan only allows daily crons. For near-exact timing change it to `*/15 * * * *` on a paid plan, or self-host, where the scheduler ticks every minute. **Publish now** always works immediately.
- **No stats from LinkedIn.** Its API doesn't let apps read your post analytics, so Insights is import-based. CSV columns are matched by keyword because I couldn't verify LinkedIn's exact export headers; if an import finds nothing, make sure the header row contains "Impressions".
- **Text posts only.** The cron publishes text. Carousels are PDFs you upload as document posts, and images and video are downloaded and attached by hand (or through Claude Code with the publisher skill).
- **Styled letters cost accessibility.** Bold/italic letters are Unicode math characters. Screen readers spell them out and search can't index them, so use them for a few words, not whole posts.
- **The "sounds human?" score is a heuristic**, ported from the `li-human` skill. It is not a real AI detector.
- **Canva has no public prompt-to-design API** for personal accounts. The button opens Canva's template search and copies your prompt; fully prompt-driven designs happen through Claude Code with the Canva connector.
- **Single-user by design.** One password, one LinkedIn profile, whole-file saves. It isn't built for teams.

## Credits

- LinkedIn skills: [`sergebulaev/linkedin-skills`](https://github.com/sergebulaev/linkedin-skills), [`Jakeschincariol/linkedin-agent-skill`](https://github.com/Jakeschincariol/linkedin-agent-skill) and [`aaitor/skill-publish-to-linkedin`](https://github.com/aaitor/skill-publish-to-linkedin), all MIT.
- Typeface: [Geist](https://vercel.com/font) by Vercel.
- The human-score checks are a TypeScript port of the five-check panel in `li-human`.

---

<div align="center"><sub>Built with Claude Code. Not affiliated with or endorsed by LinkedIn.</sub></div>
