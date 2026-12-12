// Builds the Next.js app in standalone mode and copies it to desktop/server,
// which electron-builder ships as a resource and main.cjs runs on 127.0.0.1.
import { execSync } from "child_process";
import { cpSync, existsSync, rmSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const out = path.join(here, "server");
const standalone = path.join(root, ".next", "standalone");

execSync("npm run build", { cwd: root, stdio: "inherit", env: { ...process.env, SELF_HOST_BUILD: "1", NEXT_TELEMETRY_DISABLED: "1" } });

rmSync(out, { recursive: true, force: true });
cpSync(standalone, out, { recursive: true });
cpSync(path.join(root, ".next", "static"), path.join(out, ".next", "static"), { recursive: true });
if (existsSync(path.join(root, "public"))) cpSync(path.join(root, "public"), path.join(out, "public"), { recursive: true });
// Never ship the developer's own posts or settings inside the app.
rmSync(path.join(out, "data"), { recursive: true, force: true });
for (const f of [".env", ".env.local"]) rmSync(path.join(out, f), { force: true });
console.log(`Server ready in ${path.relative(root, out)}`);
