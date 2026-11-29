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
| `middleware.ts` | Password gate. In production the app refuses to serve without `APP_PASSWORD` |

### Installed skills (all MIT, vendored unmodified in `skills-vendor/`)
- [`sergebulaev/linkedin-skills`](https://github.com/sergebulaev/linkedin-skills): 12 skills (post writer, comment drafter, humanizer, planner, analytics...)
- [`Jakeschincariol/linkedin-agent-skill`](https://github.com/Jakeschincariol/linkedin-agent-skill): 11 `li-*` skills (post, carousel, plan, audit, DM...)
- [`aaitor/skill-publish-to-linkedin`](https://github.com/aaitor/skill-publish-to-linkedin): publisher on the official LinkedIn API, stdlib-only Python

Some `linkedin-skills` features call Publora or Apify and need their own keys (see `skills-vendor/linkedin-skills/.env.example`). The UI and cron don't need them.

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
