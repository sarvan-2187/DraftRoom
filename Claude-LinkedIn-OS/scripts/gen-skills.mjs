// Indexes .claude/skills/*/SKILL.md frontmatter into lib/skills.generated.json for the UI.
import { readdirSync, readFileSync, writeFileSync, realpathSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, ".claude", "skills");
const sourceOf = (real) =>
  real.includes("linkedin-agent-skill") ? "li-* pack"
  : real.includes("publish-to-linkedin") ? "official publisher"
  : "linkedin-skills bundle";

function frontmatter(text) {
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

const skills = readdirSync(dir).sort().map((entry) => {
  const real = realpathSync(join(dir, entry));
  const fm = frontmatter(readFileSync(join(real, "SKILL.md"), "utf8"));
  return { name: fm.name || entry, description: (fm.description || "").slice(0, 400), source: sourceOf(real) };
});
writeFileSync(join(root, "lib", "skills.generated.json"), JSON.stringify(skills, null, 2) + "\n");
console.log(`indexed ${skills.length} skills`);
