import { promises as fs } from "fs";
import path from "path";
import type { Db } from "./types";

const LOCAL_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(process.cwd(), "data");

function github() {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO;
  if (!token || !repo) return null;
  return {
    token, repo,
    branch: process.env.GITHUB_BRANCH || "main",
    dir: path.posix.dirname(process.env.GITHUB_DATA_PATH || "data/posts.json"),
  };
}

type Gh = NonNullable<ReturnType<typeof github>>;

async function ghRequest(cfg: Gh, name: string, method: string, body?: unknown, accept = "application/vnd.github+json") {
  const url = `https://api.github.com/repos/${cfg.repo}/contents/${cfg.dir}/${name}` +
    (method === "GET" ? `?ref=${encodeURIComponent(cfg.branch)}` : "");
  return fetch(url, {
    method,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      Accept: accept,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "draftroom",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function read<T>(name: string, empty: T): Promise<{ db: T; sha?: string }> {
  const cfg = github();
  if (cfg) {
    const res = await ghRequest(cfg, name, "GET");
    if (res.status === 404) return { db: empty };
    if (!res.ok) throw new Error(`GitHub read failed (${res.status})`);
    const json = (await res.json()) as { content: string; sha: string };
    const text = Buffer.from(json.content, "base64").toString("utf8");
    return { db: JSON.parse(text) as T, sha: json.sha };
  }
  if (process.env.VERCEL) {
    throw new Error("Storage not configured: set GITHUB_TOKEN and GITHUB_REPO in Vercel.");
  }
  try {
    return { db: JSON.parse(await fs.readFile(path.join(LOCAL_DIR, name), "utf8")) as T };
  } catch {
    return { db: empty };
  }
}

/** Returns false on a write conflict so the caller can re-read and retry. */
async function write(name: string, db: unknown, sha: string | undefined, message: string): Promise<boolean> {
  const cfg = github();
  const text = JSON.stringify(db, null, 2) + "\n";
  if (cfg) {
    const res = await ghRequest(cfg, name, "PUT", {
      message, branch: cfg.branch, sha,
      content: Buffer.from(text).toString("base64"),
    });
    if (res.status === 409 || res.status === 422) return false;
    if (!res.ok) throw new Error(`GitHub write failed (${res.status})`);
    return true;
  }
  await fs.mkdir(LOCAL_DIR, { recursive: true });
  await fs.writeFile(path.join(LOCAL_DIR, name), text);
  return true;
}

export async function getJson<T>(name: string, empty: T): Promise<T> {
  return (await read(name, empty)).db;
}

/** Read-modify-write with optimistic-concurrency retry. */
export async function mutateJson<T, R>(name: string, empty: T, message: string, fn: (db: T) => R | Promise<R>): Promise<R> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { db, sha } = await read(name, empty);
    const result = await fn(db);
    if (await write(name, db, sha, `chore(data): ${message}`)) return result;
  }
  throw new Error("Could not save: repeated write conflicts.");
}

export const getDb = () => getJson<Db>("posts.json", { posts: [] });
export const mutate = <T,>(message: string, fn: (db: Db) => T | Promise<T>) =>
  mutateJson<Db, T>("posts.json", { posts: [] }, message, fn);

export const storedRemotely = () => !!github();

// ---- Binary files (carousel pictures). Names are content hashes, so a file never changes once written.
const ASSET_DIR = "carousel-assets";
const ASSET_NAME = /^[a-f0-9]{64}\.(jpg|png|webp)$/;
export const isAssetName = (n: string) => ASSET_NAME.test(n);

export async function putAsset(name: string, data: Buffer): Promise<void> {
  if (!isAssetName(name)) throw new Error("Bad asset name");
  const cfg = github();
  if (cfg) {
    const res = await ghRequest(cfg, `${ASSET_DIR}/${name}`, "PUT", {
      message: "chore(data): carousel image", branch: cfg.branch, content: data.toString("base64"),
    });
    // 422 without a sha means the file is already there; same name means same bytes.
    if (!res.ok && res.status !== 422) throw new Error(`GitHub write failed (${res.status})`);
    return;
  }
  if (process.env.VERCEL) throw new Error("Storage not configured: set GITHUB_TOKEN and GITHUB_REPO in Vercel.");
  const dir = path.join(LOCAL_DIR, ASSET_DIR), file = path.join(dir, name);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(file, data, { flag: "wx" }).catch((e: NodeJS.ErrnoException) => { if (e.code !== "EEXIST") throw e; });
}

export async function getAsset(name: string): Promise<Buffer | null> {
  if (!isAssetName(name)) return null;
  const cfg = github();
  if (cfg) {
    const res = await ghRequest(cfg, `${ASSET_DIR}/${name}`, "GET", undefined, "application/vnd.github.raw");
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GitHub read failed (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }
  try { return await fs.readFile(path.join(LOCAL_DIR, ASSET_DIR, name)); } catch { return null; }
}

/** Delete local pictures no saved deck uses. On GitHub they stay: each delete would be another commit. */
export async function pruneAssets(keep: Set<string>): Promise<void> {
  if (github() || process.env.VERCEL) return;
  const dir = path.join(LOCAL_DIR, ASSET_DIR);
  const names = await fs.readdir(dir).catch(() => [] as string[]);
  await Promise.all(names.filter((n) => isAssetName(n) && !keep.has(n)).map((n) => fs.unlink(path.join(dir, n)).catch(() => {})));
}
