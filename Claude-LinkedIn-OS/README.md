# Claude LinkedIn OS

One home for your LinkedIn writing. Draft with Claude, schedule in a visual UI, approve, and let a cron publish. Typeset in [Geist](https://vercel.com/font), deployed on Vercel.

```
Compose (UI or Claude)  ->  Draft  ->  Approve + time  ->  Cron publishes  ->  Published + URL
```

Only **approved** posts are ever published, and only once their time has passed. Drafts never go out.

## What's inside

| Part | What it does |
|---|---|
| `app/` | Next.js 14 UI: queue with a 14-day strip, composer with LinkedIn preview and "Draft with Claude", skills browser, setup checklist |
| `data/posts.json` | The post database, committed to git (the repo is the home for all posts) |
| `app/api/cron/publish` | Vercel Cron target. Publishes due, approved posts through LinkedIn's official Posts API |
| `.claude/skills/` | 24 LinkedIn skills for Claude Code (below) |
| Studio | Carousel (PDF for LinkedIn document posts), image, pamphlet and video generation, each with **Open in Canva** |
| Voice | Paste your real posts; every draft, carousel and caption is written to match them |
| Composer toolbar | Sans / serif / mono bold and italic, underline, strike, using Unicode math letters (the Cambria Math range) |
| `middleware.ts` | Password gate. In production the app refuses to serve without `APP_PASSWORD` |

### Installed skills (all MIT, vendored unmodified in `skills-vendor/`)
- [`sergebulaev/linkedin-skills`](https://github.com/sergebulaev/linkedin-skills): 12 skills (post writer, comment drafter, humanizer, planner, analytics...)
- [`Jakeschincariol/linkedin-agent-skill`](https://github.com/Jakeschincariol/linkedin-agent-skill): 11 `li-*` skills (post, carousel, plan, audit, DM...)
- [`aaitor/skill-publish-to-linkedin`](https://github.com/aaitor/skill-publish-to-linkedin): publisher on the official LinkedIn API, stdlib-only Python

Some `linkedin-skills` features call Publora or Apify and need their own keys (see `skills-vendor/linkedin-skills/.env.example`). The UI and cron don't need them.

## Studio, voice and formatting

**Formatting.** LinkedIn has no rich text, so the composer converts selected text to Unicode Mathematical Alphanumeric letters (𝗦𝗮𝗻𝘀 𝗯𝗼𝗹𝗱, 𝐒𝐞𝐫𝐢𝐟 𝐛𝐨𝐥𝐝, 𝑆𝑒𝑟𝑖𝑓 𝑖𝑡𝑎𝑙𝑖𝑐, 𝚖𝚘𝚗𝚘). Screen readers spell these out letter by letter and search can't index them, so use them for a few words, not whole posts. "Plain" reverses any style.

**Voice.** Paste posts in the Voice tab, then "Build voice profile with Claude". Samples and profile are stored in `data/voice.json` and injected into every generation.

**Carousel.** Claude writes the slides and a caption; pick a theme; edit any slide; Download PDF (1080x1350 per page) and upload it as a LinkedIn document post. The cron and API publish text posts only.

**Image and video** use [Replicate](https://replicate.com) because Anthropic models don't generate media. Set `REPLICATE_API_TOKEN`; choose models with `REPLICATE_IMAGE_MODEL` and `REPLICATE_VIDEO_MODEL` (defaults are unverified guesses, so check the current catalogue). Output links expire in about an hour, so download what you want. Video is billed per run.

**Pamphlet.** Pick a type and layout (tri-fold or single sheet), Claude writes the copy, optionally generate a cover image, then Download PDF. Treat it as a first draft and refine it in Canva.

**Open in Canva** opens Canva's template search for the format and copies your prompt to the clipboard for Magic Design. Canva offers no public prompt-to-design API for personal accounts, so true prompt-driven Canva generation happens through Claude Code with the Canva connector (see `CLAUDE.md`).

## Planning, learning and engagement

| Tab | What it does | Notes |
|---|---|---|
| **Ideas** | "Interview me": 5 rotating questions about your week, Claude turns your answers into 10 post ideas; manual add; "Write this" opens the composer | Stored in `data/ideas.json` |
| **Calendar** | Month grid, drag a post to reschedule (time of day kept), click a day to start a post, "Plan my week" from your pillars and idea bank | Keyboard: focus a post and press Enter to edit its time |
| **Studio > Repurpose** | Public https link or pasted text becomes a post plus a 7-slide carousel | Server-side fetch blocks private/local addresses. YouTube and PDFs: paste the text |
| **Composer** | 3 alternative hooks (different formulas), "sounds human?" score, one-click typography cleanup, save to Library | Score is a local heuristic ported from `li-human`, not a real AI detector |
| **Engage** | Paste someone's post, get 3 comment drafts to copy | Draft-only. It never comments for you |
| **Library** | Your best posts and fill-in templates (`{{like this}}`) | Posts with `{{…}}` or `[add: …]` can't be approved or published |
| **Insights** | Import LinkedIn's analytics export as CSV (or type numbers in), see impressions, engagement rate and best weekday, ask Claude for a post-mortem | LinkedIn gives apps no way to read stats, so this is import-based |

CSV import matches columns by keyword (impressions, reactions/likes, comments, shares/reposts, date, URL), because I couldn't verify LinkedIn's exact export headers. If an import finds nothing, check that the header row contains "Impressions".

## Run locally
```bash
npm install
cp .env.example .env.local   # all optional locally; posts go to data/posts.json
npm run dev
```

## Deploy on Vercel
1. Push this folder to GitHub (its own repo, or keep it in a subfolder and set **Root Directory** to `Claude-LinkedIn-OS`).
2. Import the repo in Vercel. Framework is auto-detected.
3. Add the environment variables from `.env.example`:
   - `APP_PASSWORD`, `CRON_SECRET`: required.
   - `GITHUB_TOKEN` (fine-grained, Contents read/write on this repo only), `GITHUB_REPO`, `GITHUB_BRANCH`, `GITHUB_DATA_PATH`: Vercel's filesystem is read-only, so posts are saved by committing `data/posts.json`.
   - `LINKEDIN_ACCESS_TOKEN`: see below.
   - `ANTHROPIC_API_KEY`: enables Draft with Claude.
4. Deploy, open the URL, and check the **Setup** tab.

`vercel.json` sets `ignoreCommand` so data-only commits don't trigger a redeploy.

### LinkedIn token
Create an app at linkedin.com/developers with "Share on LinkedIn" (`w_member_social`) and "Sign In with LinkedIn using OpenID Connect". Then use the vendored publisher to authorize and print a token:
`python3 skills-vendor/publish-to-linkedin/scripts/linkedin.py auth`. Setup details are in `skills-vendor/publish-to-linkedin/docs/installation.md`. The token **expires in about 60 days**; the Setup tab shows when it stops working.

### Cron timing
`vercel.json` runs the publisher **once a day at 13:00 UTC**, because Hobby plans only allow daily crons. A post scheduled for 09:00 goes out at the next run. On Pro, change the schedule to `*/15 * * * *` for near-exact timing. **Publish now** in the queue always works immediately.

## Using it through Claude Code
Open this folder in Claude Code and ask, for example, "draft a post about X for Thursday 9am". Claude follows `CLAUDE.md`: draft, humanize, show you the exact text, and only then write it to `data/posts.json` or publish.
