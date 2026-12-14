// GET /api/releases: the release list the landing page renders. Cached at Vercel's edge for 2 minutes,
// so a new release shows up on the page within about 2 minutes of its installers being attached.
const { releases, downloadUrl, send, fail } = require("./_github");

module.exports = async (req, res) => {
  try {
    const list = await releases();
    const out = list.map((r) => ({
      tag_name: r.tag_name,
      name: r.name,
      published_at: r.published_at,
      body: r.body || "",
      assets: (r.assets || []).filter((a) => a.state === "uploaded").map((a) => ({ name: a.name, size: a.size, browser_download_url: downloadUrl(a) })),
    }));
    send(res, 200, { releases: out }, { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=86400" });
  } catch (e) { fail(res, e); }
};
