// GET /api/download?id=123: send the visitor to GitHub's short-lived link for one installer.
// Only files attached to a published release are served; drafts and anything else are refused.
const { releases, assetLocation, send, fail } = require("./_github");

module.exports = async (req, res) => {
  try {
    const id = new URL(req.url, "http://x").searchParams.get("id") || "";
    if (!/^\d{1,15}$/.test(id)) return send(res, 400, { error: "Bad download id." });
    const known = (await releases()).some((r) => (r.assets || []).some((a) => String(a.id) === id));
    if (!known) return send(res, 404, { error: "No such download." });
    send(res, 302, "", { Location: await assetLocation(id), "Cache-Control": "no-store" });
  } catch (e) { fail(res, e); }
};
