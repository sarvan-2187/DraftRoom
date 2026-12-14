// GET /download/mac (also win, linux, deb, zip, sums): always the newest installer, for links in posts and docs.
const { releases, assetLocation, viaProxy, send, fail } = require("./_github");

const MATCH = { mac: /\.dmg$/i, zip: /mac\.zip$/i, win: /\.exe$/i, linux: /\.AppImage$/i, deb: /\.deb$/i, sums: /SHA256SUMS/i };

module.exports = async (req, res) => {
  try {
    const os = (new URL(req.url, "http://x").searchParams.get("os") || "").toLowerCase();
    const test = MATCH[os];
    if (!test) return send(res, 404, { error: `Unknown platform. Use one of: ${Object.keys(MATCH).join(", ")}.` });
    for (const r of await releases()) {
      const a = (r.assets || []).find((x) => x.state === "uploaded" && test.test(x.name));
      if (a) return send(res, 302, "", viaProxy() ? { Location: await assetLocation(a.id), "Cache-Control": "no-store" } : { Location: a.browser_download_url, "Cache-Control": "public, s-maxage=120" });
    }
    send(res, 404, { error: "No release has that file yet." });
  } catch (e) { fail(res, e); }
};
