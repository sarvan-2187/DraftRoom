// Shared GitHub access for the landing page's functions.
// Public repository: nothing to set. Downloads go straight to GitHub and release reads are cached at the edge.
// Private repository: set GITHUB_TOKEN (fine-grained, read-only "Contents"). It stays on the server.
const API = process.env.GITHUB_API || "https://api.github.com";
const REPO = process.env.RELEASES_REPO || "sarvan-2187/DraftRoom";

async function gh(path, init = {}) {
  const token = process.env.GITHUB_TOKEN;
  return fetch(`${API}/repos/${REPO}${path}`, {
    ...init,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "draftroom-site",
      ...(init.headers || {}),
    },
  });
}

/** Published releases (no drafts or pre-releases), newest first. */
async function releases() {
  const res = await gh("/releases?per_page=15");
  if (!res.ok) throw Object.assign(new Error(`GitHub answered ${res.status}`), { status: 502 });
  const list = await res.json();
  return list.filter((r) => !r.draft && !r.prerelease);
}

/** Where a visitor downloads an asset: GitHub's public link, or through /api/download when a token says the repo is private. */
const viaProxy = () => Boolean(process.env.GITHUB_TOKEN);
const downloadUrl = (a) => (viaProxy() ? `/api/download?id=${a.id}` : a.browser_download_url);

/** The asset's real download address: a signed link GitHub keeps valid for a few minutes. */
async function assetLocation(id) {
  const res = await gh(`/releases/assets/${id}`, { headers: { Accept: "application/octet-stream" }, redirect: "manual" });
  const loc = res.headers.get("location");
  if (res.status >= 300 && res.status < 400 && loc) return loc;
  throw Object.assign(new Error(`GitHub answered ${res.status}`), { status: res.status === 404 ? 404 : 502 });
}

function send(res, status, body, headers = {}) {
  res.statusCode = status;
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
  if (body !== undefined && typeof body !== "string") { res.setHeader("Content-Type", "application/json; charset=utf-8"); body = JSON.stringify(body); }
  res.end(body);
}

const fail = (res, e) => send(res, e.status || 500, { error: e.message || "Something went wrong" }, { "Cache-Control": "no-store" });

module.exports = { releases, assetLocation, downloadUrl, viaProxy, send, fail, REPO };
