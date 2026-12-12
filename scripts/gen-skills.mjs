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

const skills = readdirSync(dir).sort().map((entry) => {
  const real = skillDir(entry);
  const fm = frontmatter(readFileSync(join(real, "SKILL.md"), "utf8"));
  return { name: fm.name || entry, description: (fm.description || "").slice(0, 400), source: sourceOf(real) };
});
writeFileSync(join(root, "lib", "skills.generated.json"), JSON.stringify(skills, null, 2) + "\n");
console.log(`indexed ${skills.length} skills`);
