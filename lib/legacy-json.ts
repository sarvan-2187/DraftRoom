// Read-only access to the JSON files Draftroom used before the database, for the one-time import.
// Local: DATA_DIR. On Vercel installs from before the database: the GitHub repo they were committed to.
import { promises as fs, existsSync, mkdirSync, renameSync } from "node:fs";
import path from "node:path";

export interface LegacySource {
  /** Parsed JSON, or null when the file isn't there. Throws if it exists but can't be read or parsed. */
  read(name: string): Promise<unknown | null>;
  asset(name: string): Promise<Buffer | null>;
  /** Moves the imported files out of the way so nothing reads them again. */
  archive(): Promise<void>;
}

export const LEGACY_FILES = ["posts.json", "voice.json", "settings.json", "ideas.json", "swipe.json", "metrics.json", "carousel.json"];
const ASSET_DIR = "carousel-assets";

export function localSource(dir: string): LegacySource {
  return {
    async read(name) {
      let text: string;
      try { text = await fs.readFile(path.join(dir, name), "utf8"); }
      catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return null; throw e; }
      return JSON.parse(text);
    },
    async asset(name) {
      try { return await fs.readFile(path.join(dir, ASSET_DIR, name)); } catch { return null; }
    },
    async archive() {
      const present = [...LEGACY_FILES, ASSET_DIR].filter((n) => existsSync(path.join(dir, n)));
      if (!present.length) return;
      const base = path.join(dir, `imported-${new Date().toISOString().slice(0, 10)}`);
      let target = base;
      for (let i = 2; existsSync(target); i++) target = `${base}-${i}`;
      mkdirSync(target);
      for (const n of present) renameSync(path.join(dir, n), path.join(target, n));
    },
  };
}

/** The GitHub-Contents storage older Vercel installs used. Null unless GITHUB_TOKEN and GITHUB_REPO are set. */
export function githubSource(): LegacySource | null {
  const token = process.env.GITHUB_TOKEN, repo = process.env.GITHUB_REPO;
  if (!token || !repo) return null;
  const branch = process.env.GITHUB_BRANCH || "main";
  const dir = path.posix.dirname(process.env.GITHUB_DATA_PATH || "data/posts.json");
  const get = (name: string, accept: string) =>
    fetch(`https://api.github.com/repos/${repo}/contents/${dir}/${name}?ref=${encodeURIComponent(branch)}`, {
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, Accept: accept, "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "draftroom" },
    });
  return {
    async read(name) {
      const res = await get(name, "application/vnd.github.raw");
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`GitHub read failed (${res.status})`);
      return JSON.parse(await res.text());
    },
    async asset(name) {
      const res = await get(`${ASSET_DIR}/${name}`, "application/vnd.github.raw");
      return res.ok ? Buffer.from(await res.arrayBuffer()) : null;
    },
    // The files stay in the repo; the import marker in the database stops a second import.
    async archive() {},
  };
}
