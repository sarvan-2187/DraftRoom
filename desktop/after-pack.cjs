// electron-builder filters node_modules and dot-folders out of extraResources, but the
// Next.js standalone server needs both. Copy desktop/server into resources/server verbatim.
const fs = require("fs");
const path = require("path");

exports.default = async function afterPack(context) {
  const name = context.packager.appInfo.productFilename;
  const resources = context.electronPlatformName === "darwin"
    ? path.join(context.appOutDir, `${name}.app`, "Contents", "Resources")
    : path.join(context.appOutDir, "resources");
  const src = path.join(__dirname, "server");
  if (!fs.existsSync(path.join(src, "server.js"))) throw new Error("desktop/server is missing: run `npm run server` first.");
  const dest = path.join(resources, "server");
  fs.rmSync(dest, { recursive: true, force: true });
  fs.cpSync(src, dest, { recursive: true });
};
