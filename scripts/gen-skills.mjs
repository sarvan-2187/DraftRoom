// Indexes .claude/skills/*/SKILL.md frontmatter into lib/skills.generated.json for the UI.
import { readdirSync, readFileSync, writeFileSync, realpathSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, ".claude", "skills");
const sourceOf = (real) =>
  real.includes("linkedin-agent-skill") ? "li-* pack"
  : real.includes("publish-to-linkedin") ? "official publisher"
  : "linkedin-skills bundle";

function frontmatter(text) {
  text = text.replace(/\r\n/g, "\n");
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  if (!m) return {};
  const lines = m[1].split("\n");
  const out = {};
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^([a-z-]+):\s*(.*)$/);
    if (!kv) continue;
    let [, k, v] = kv;
    if (/^[>|][-+]?$/.test(v)) {
      const buf = [];
      while (i + 1 < lines.length && /^\s+/.test(lines[i + 1])) buf.push(lines[++i].trim());
      v = buf.join(" ");
    }
    out[k] = v.replace(/^["']|["']$/g, "");
  }
  return out;
}

// Git on Windows may check symlinks out as small text files holding the target path.
function skillDir(entry) {
  const p = join(dir, entry);
  if (statSync(p).isDirectory()) return realpathSync(p);
  return resolve(dir, readFileSync(p, "utf8").trim());
}

// How each skill runs inside Draftroom (Skills tab -> Run). Every skill is prompt text plus
// reference files; the app sends that text to the chosen AI engine with no tools, so steps that
// fetch URLs, call Apify/Publora, run scripts or post to LinkedIn are skipped. `hint` tells the
// user what to paste. `off` marks skills whose core job needs those tools.
const RUN = {
  "li-audit": { hint: "Paste your past posts with their numbers (impressions, reactions, comments, date)." },
  "li-carousel": { hint: "Describe the topic, or paste a post to turn into slides." },
  "li-comment": { hint: "Paste the post you want to comment on, plus the author's name and role if you have them." },
  "li-dm": { hint: "Who you're writing to and why: their role, how you know them, what you want from it." },
  "li-human": { hint: "Paste a draft to strip the AI tells from.", note: "Its Python checker doesn't run here. For a score, use \"Sounds human?\" in Compose." },
  "li-inbox": { hint: "Paste the messages or connection requests to triage." },
  "li-plan": { hint: "Your topics or pillars, how often you post, and anything happening this week." },
  "li-post": { hint: "The raw idea: what happened, to whom, and what it cost or returned." },
  "li-profile": { hint: "Paste your headline, About section and experience." },
  "li-reply": { hint: "Paste the comments on your post, with names and roles if you have them." },
  "li-repurpose": { hint: "Paste the transcript, article or newsletter text (not a link)." },
  "linkedin-comment-drafter": { hint: "Paste the post text (links can't be opened here).", note: "Drafts only: it can't read a post from its URL or post the comment for you." },
  "linkedin-content-planner": { hint: "Your theme, audience and 3-5 content pillars." },
  "linkedin-employee-advocacy": { hint: "Your team: size, roles, goals and any brand rules." },
  "linkedin-engager-analytics": { hint: "Paste the people who engaged with a post: one per line, name and headline.", note: "Can't pull engagers from LinkedIn here; it works on the list you paste." },
  "linkedin-hook-extractor": { hint: "Paste the full text of a post that did well." },
  "linkedin-humanizer": { hint: "Paste the post or comment to humanize.", note: "Its scripts don't run here, and its longest reference files are trimmed." },
  "linkedin-interviewer": { hint: "Say what you'd like to post about, then answer its questions as they come." },
  "linkedin-post-writer": { hint: "Your topic, who it's for, and anything true you want in it." },
  "linkedin-profile-optimizer": { hint: "Paste your headline, About, experience and featured section." },
  "linkedin-reply-handler": { hint: "Paste your post and the comment(s) you want to reply to." },
  "linkedin-repurposer": { hint: "Paste the tweet, thread, blog post or transcript." },
  "linkedin-thread-monitor": { off: "Tracks live comment threads over time, which needs LinkedIn data access. Use it in Claude Code with an Apify token." },
  "publish-to-linkedin": { off: "Publishes to LinkedIn. Draftroom publishes approved posts itself, from the Queue." },
};

const MAX_SKILL = 40_000, MAX_FILE = 14_000;
const SKIP = /^(readme|security|license|changelog|contributing)(\.|$)/i;

function listFiles(base, sub = "") {
  return readdirSync(join(base, sub), { withFileTypes: true }).flatMap((e) => {
    const rel = sub ? `${sub}/${e.name}` : e.name;
    if (e.isDirectory()) return /^(scripts|tests?|evals?|docs|node_modules|\.)/.test(e.name) ? [] : listFiles(base, rel);
    return /\.(md|json)$/i.test(e.name) && rel !== "SKILL.md" && !SKIP.test(e.name) ? [rel] : [];
  });
}

/** SKILL.md, then its reference files (those it mentions first), within MAX_SKILL characters. */
function bundle(real, body) {
  const files = listFiles(real).sort((a, b) => Number(body.includes(b)) - Number(body.includes(a)) || a.localeCompare(b));
  let text = body.replace(/\r\n/g, "\n").trim();
  const left = [];
  for (const f of files) {
    let c = readFileSync(join(real, f), "utf8").replace(/\r\n/g, "\n").trim();
    if (c.length > MAX_FILE) c = c.slice(0, MAX_FILE) + "\n[... trimmed ...]";
    const block = `\n\n<reference file="${f}">\n${c}\n</reference>`;
    if (text.length + block.length > MAX_SKILL) { left.push(f); continue; }
    text += block;
  }
  if (left.length) text += `\n\n(Reference files not included: ${left.join(", ")}.)`;
  return text;
}

const prompts = {};
const skills = readdirSync(dir).sort().map((entry) => {
  const real = skillDir(entry);
  const body = readFileSync(join(real, "SKILL.md"), "utf8");
  const fm = frontmatter(body);
  const name = fm.name || entry;
  const run = RUN[name] ?? { off: "Not set up to run in the app yet." };
  if (!run.off) prompts[name] = bundle(real, body);
  return {
    name, description: (fm.description || "").slice(0, 400), source: sourceOf(real),
    runnable: !run.off, hint: run.hint ?? "", note: run.off ?? run.note ?? "",
  };
});
writeFileSync(join(root, "lib", "skills.generated.json"), JSON.stringify(skills, null, 2) + "\n");
// Server-only: the instructions each runnable skill sends to the AI engine. Rebuilt on every build.
writeFileSync(join(root, "lib", "skill-prompts.generated.json"), JSON.stringify(prompts) + "\n");
const kb = Math.round(Buffer.byteLength(JSON.stringify(prompts)) / 1024);
console.log(`indexed ${skills.length} skills, ${Object.keys(prompts).length} runnable (${kb} KB of instructions)`);
