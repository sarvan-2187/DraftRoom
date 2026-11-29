import { promises as fs } from "fs";
import path from "path";
import type { Db } from "./types";

const LOCAL_FILE = path.join(process.cwd(), "data", "posts.json");

function github() {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO;
  if (!token || !repo) return null;
  return {
    token, repo,
    branch: process.env.GITHUB_BRANCH || "main",
    file: process.env.GITHUB_DATA_PATH || "data/posts.json",
  };
}

type Gh = NonNullable<ReturnType<typeof github>>;

async function ghRequest(cfg: Gh, method: string, body?: unknown) {
  const url = `https://api.github.com/repos/${cfg.repo}/contents/${cfg.file}` +
    (method === "GET" ? `?ref=${encodeURIComponent(cfg.branch)}` : "");
  return fetch(url, {
    method,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "claude-linkedin-os",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function read(): Promise<{ db: Db; sha?: string }> {
  const cfg = github();
  if (cfg) {
    const res = await ghRequest(cfg, "GET");
    if (res.status === 404) return { db: { posts: [] } };
    if (!res.ok) throw new Error(`GitHub read failed (${res.status})`);
    const json = (await res.json()) as { content: string; sha: string };
    const text = Buffer.from(json.content, "base64").toString("utf8");
    return { db: JSON.parse(text) as Db, sha: json.sha };
  }
  if (process.env.VERCEL) {
    throw new Error("Storage not configured: set GITHUB_TOKEN and GITHUB_REPO in Vercel.");
  }
  try {
    return { db: JSON.parse(await fs.readFile(LOCAL_FILE, "utf8")) as Db };
  } catch {
    return { db: { posts: [] } };
  }
}

/** Returns false on a write conflict so the caller can re-read and retry. */
async function write(db: Db, sha: string | undefined, message: string): Promise<boolean> {
  const cfg = github();
  const text = JSON.stringify(db, null, 2) + "\n";
  if (cfg) {
    const res = await ghRequest(cfg, "PUT", {
      message, branch: cfg.branch, sha,
      content: Buffer.from(text).toString("base64"),
    });
    if (res.status === 409 || res.status === 422) return false;
    if (!res.ok) throw new Error(`GitHub write failed (${res.status})`);
    return true;
  }
  await fs.mkdir(path.dirname(LOCAL_FILE), { recursive: true });
  await fs.writeFile(LOCAL_FILE, text);
  return true;
}

export async function getDb(): Promise<Db> {
  return (await read()).db;
}

/** Read-modify-write with optimistic-concurrency retry. */
export async function mutate<T>(message: string, fn: (db: Db) => T | Promise<T>): Promise<T> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { db, sha } = await read();
    const result = await fn(db);
    if (await write(db, sha, `chore(posts): ${message}`)) return result;
  }
  throw new Error("Could not save: repeated write conflicts.");
}
