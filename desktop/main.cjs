// Draftroom desktop: runs the same Next.js server on 127.0.0.1 and shows it in a window.
// Data stays on this computer, and the AI engine can use the claude, codex, agy, copilot, opencode or grok logins
// that already exist here.
const { app, BrowserWindow, Menu, Tray, dialog, ipcMain, nativeImage, session, shell } = require("electron");
const { spawn, execFile } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const net = require("net");
const os = require("os");
const path = require("path");

const APP_NAME = "Draftroom";
app.setName(APP_NAME);

// Low memory: no GPU process (the UI is plain CSS), and keep the renderer's heap small.
app.disableHardwareAcceleration();
app.commandLine.appendSwitch("js-flags", "--max-old-space-size=256");
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion,MediaRouter,DialMediaRouteProvider,AutofillServerCommunication");
// Fewer processes: run the GPU/compositor and network service inside the main process.
app.commandLine.appendSwitch("in-process-gpu");
app.commandLine.appendSwitch("enable-features", "NetworkServiceInProcess2");
app.commandLine.appendSwitch("renderer-process-limit", "1");
if (!app.requestSingleInstanceLock()) app.quit();

const userDir = () => app.getPath("userData");
const dataDir = () => path.join(userDir(), "data");
const envFile = () => path.join(userDir(), "draftroom.env");
const serverDir = () => app.isPackaged
  ? path.join(process.resourcesPath, "server")
  : path.join(__dirname, "server");

let server = null;
let win = null;
let tray = null;
let quitting = false;
let origin = "";
const password = crypto.randomBytes(24).toString("base64url");

// ------------------------------------------------------------ settings file

const ENV_TEMPLATE = `# Draftroom desktop settings. Restart Draftroom after editing.
# Lines are KEY=value. Nothing here leaves this computer except to the service it is for.

# LinkedIn (needed to publish). Expires after about 60 days.
LINKEDIN_ACCESS_TOKEN=
LINKEDIN_PERSON_URN=

# AI engine. With nothing set, Draftroom uses whichever CLI you are signed in to:
# claude (Claude Code), codex (ChatGPT), agy (Antigravity), copilot (GitHub),
# opencode or grok (Grok Build, formerly Cursor). Pick one in Setup.
ANTHROPIC_API_KEY=
CLAUDE_BIN=
CODEX_BIN=
AGY_BIN=
COPILOT_BIN=
OPENCODE_BIN=
GROK_BIN=

# Image and video generation (optional)
REPLICATE_API_TOKEN=
`;

function readEnvFile() {
  const file = envFile();
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, ENV_TEMPLATE, { mode: 0o600 });
  }
  const out = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || !m[2]) continue;
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

// ------------------------------------------------------------ PATH for the CLIs

// Apps started from the Dock/Start menu don't get the shell's PATH, so `claude` or `agy`
// installed in ~/.local/bin or Homebrew would be invisible. Ask the login shell for it.
function shellPath() {
  if (process.platform === "win32") return Promise.resolve("");
  const sh = process.env.SHELL || (process.platform === "darwin" ? "/bin/zsh" : "/bin/bash");
  return new Promise((resolve) => {
    // detached: no controlling terminal, so an interactive shell can't stop itself waiting for one.
    // The timer is the backstop: never let a slow shell profile block startup.
    let done = false;
    const finish = (v) => { if (!done) { done = true; clearTimeout(t); resolve(v); } };
    const t = setTimeout(() => { try { child.kill("SIGKILL"); } catch {} finish(""); }, 5000);
    const child = execFile(sh, ["-ilc", 'printf "__DR__%s__DR__" "$PATH"'],
      { timeout: 5000, killSignal: "SIGKILL", detached: true, stdio: ["ignore", "pipe", "ignore"], env: { ...process.env, DISABLE_AUTO_UPDATE: "true" } },
      (_e, stdout) => {
        const m = String(stdout || "").match(/__DR__(.*)__DR__/);
        finish(m ? m[1] : "");
      });
  });
}

async function cliPath() {
  const home = os.homedir();
  const extra = process.platform === "win32"
    ? [path.join(process.env.APPDATA || "", "npm"), path.join(home, ".local", "bin")]
    : [path.join(home, ".local", "bin"), path.join(home, ".npm-global", "bin"), path.join(home, ".bun", "bin"),
       path.join(home, ".volta", "bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"];
  const parts = [...(await shellPath()).split(path.delimiter), ...(process.env.PATH || "").split(path.delimiter), ...extra];
  return [...new Set(parts.filter(Boolean))].join(path.delimiter);
}

// ------------------------------------------------------------ server

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

function waitForHealth(port, ms = 30000) {
  const until = Date.now() + ms;
  return new Promise((resolve, reject) => {
    const tryOnce = () => {
      const req = http.get({ host: "127.0.0.1", port, path: "/api/health", timeout: 2000 }, (res) => {
        res.resume();
        if (res.statusCode === 200) return resolve();
        retry();
      });
      req.on("error", retry);
      req.on("timeout", () => { req.destroy(); });
    };
    const retry = () => (Date.now() > until ? reject(new Error("Draftroom's server did not start.")) : setTimeout(tryOnce, 300));
    tryOnce();
  });
}

async function startServer() {
  const port = await freePort();
  fs.mkdirSync(dataDir(), { recursive: true });
  const env = {
    ...process.env,
    ...readEnvFile(),
    PATH: await cliPath(),
    ELECTRON_RUN_AS_NODE: "1",
    NODE_ENV: "production",
    NEXT_TELEMETRY_DISABLED: "1",
    HOSTNAME: "127.0.0.1",
    PORT: String(port),
    DATA_DIR: dataDir(),
    APP_PASSWORD: password,
    CRON_SECRET: crypto.randomBytes(24).toString("base64url"),
    DRAFTROOM_DESKTOP: "1",
  };
  // GitHub storage makes no sense on a desktop: keep the data on this computer.
  delete env.GITHUB_TOKEN; delete env.GITHUB_REPO; delete env.VERCEL;
  const log = fs.createWriteStream(path.join(userDir(), "server.log"), { flags: "a" });
  if (process.env.DRAFTROOM_SERVER_PROCESS === "1") {
    // Separate process: isolates the server, costs one more Node runtime (~80 MB).
    server = spawn(process.execPath, ["--max-old-space-size=192", path.join(serverDir(), "server.js")], { cwd: serverDir(), env, stdio: ["ignore", "pipe", "pipe"] });
    server.stdout.pipe(log);
    server.stderr.pipe(log);
    server.on("exit", (code) => {
      server = null;
      if (!quitting) {
        dialog.showErrorBox(APP_NAME, `The Draftroom server stopped (exit ${code}). See ${path.join(userDir(), "server.log")}.`);
        app.quit();
      }
    });
  } else {
    // Default, for low memory: run Next inside this main process, which is Node already.
    delete env.ELECTRON_RUN_AS_NODE;
    for (const k of Object.keys(process.env)) if (!(k in env)) delete process.env[k];
    Object.assign(process.env, env);
    const write = (orig) => (chunk, ...rest) => { log.write(chunk); return orig(chunk, ...rest); };
    process.stdout.write = write(process.stdout.write.bind(process.stdout));
    process.stderr.write = write(process.stderr.write.bind(process.stderr));
    const title = process.title;
    require(path.join(serverDir(), "server.js"));
    process.title = title; // Next renames the process to "next-server"; keep the app's name.
  }
  await waitForHealth(port);
  origin = `http://127.0.0.1:${port}`;
}

// ------------------------------------------------------------ window

function showWindow() {
  if (!origin) return;
  if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); return; }
  win = new BrowserWindow({
    width: 1360, height: 900, minWidth: 900, minHeight: 600, title: APP_NAME,
    backgroundColor: "#0a0a0a", show: false,
    icon: path.join(__dirname, "build", "icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false,
      backgroundThrottling: true, enableWebSQL: false,
    },
  });
  win.once("ready-to-show", () => win.show());
  win.loadURL(origin);

  // Links to LinkedIn, Canva, Replicate... open in the real browser, not inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url) && !url.startsWith(origin)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(origin)) { e.preventDefault(); if (/^https?:\/\//.test(url)) shell.openExternal(url); }
  });

  // Closing the window destroys it (freeing the renderer's memory) while Draftroom keeps
  // running in the tray, so scheduled posts still go out. Reopening builds a fresh window.
  win.on("close", () => {
    if (quitting) return;
    if (process.platform === "darwin") app.dock?.hide();
    notifyOnce();
  });
  win.on("show", () => { if (process.platform === "darwin") app.dock?.show(); });
  win.on("closed", () => { win = null; });
}

let notified = false;
function notifyOnce() {
  if (notified || !tray) return;
  notified = true;
  if (process.platform === "win32") tray.displayBalloon?.({ title: APP_NAME, content: "Still running in the tray so scheduled posts publish. Quit from the tray menu." });
}

function buildTray() {
  const icon = nativeImage.createFromPath(path.join(__dirname, "build", process.platform === "darwin" ? "trayTemplate.png" : "tray.png"));
  tray = new Tray(icon);
  tray.setToolTip(APP_NAME);
  const openAtLogin = () => app.getLoginItemSettings().openAtLogin;
  const menu = () => Menu.buildFromTemplate([
    { label: "Open Draftroom", click: showWindow },
    { type: "separator" },
    { label: "Settings file (tokens, keys)…", click: () => { readEnvFile(); shell.openPath(envFile()); } },
    { label: "Open data folder", click: () => shell.openPath(dataDir()) },
    ...(process.platform === "linux" ? [] : [{
      label: "Start at login (keeps the schedule running)", type: "checkbox", checked: openAtLogin(),
      click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked, openAsHidden: true, args: ["--hidden"] }),
    }]),
    { label: "Restart server (after editing settings)", click: () => { app.relaunch(); quit(); } },
    { type: "separator" },
    { label: "Quit Draftroom", click: quit },
  ]);
  tray.setContextMenu(menu());
  tray.on("click", showWindow);
  tray.on("right-click", () => tray.setContextMenu(menu()));
}

function appMenu() {
  if (process.platform !== "darwin") { Menu.setApplicationMenu(null); return; }
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { role: "appMenu" }, { role: "editMenu" }, { role: "viewMenu" }, { role: "windowMenu" },
  ]));
}

function quit() { quitting = true; app.quit(); }

// ------------------------------------------------------------ PDF export

ipcMain.handle("draftroom:savePdf", async (event, name) => {
  const wc = event.sender;
  if (!wc.getURL().startsWith(origin)) return null;
  const safe = String(name || "draftroom.pdf").replace(/[^\w.-]+/g, "-").replace(/(\.pdf)?$/i, ".pdf");
  const { canceled, filePath } = await dialog.showSaveDialog(BrowserWindow.fromWebContents(wc), {
    defaultPath: path.join(app.getPath("downloads"), safe),
    filters: [{ name: "PDF", extensions: ["pdf"] }],
  });
  if (canceled || !filePath) return null;
  const pdf = await wc.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { marginType: "none" } });
  fs.writeFileSync(filePath, pdf);
  shell.showItemInFolder(filePath);
  return filePath;
});

// ------------------------------------------------------------ lifecycle

app.on("second-instance", showWindow);
app.on("activate", showWindow);
app.on("window-all-closed", () => { /* stay in the tray */ });
app.on("before-quit", () => { quitting = true; });
app.on("will-quit", () => { if (server) server.kill(); });

app.whenReady().then(async () => {
  appMenu();
  try {
    await startServer();
  } catch (e) {
    dialog.showErrorBox(APP_NAME, `${e.message}\n\nLog: ${path.join(userDir(), "server.log")}`);
    quit();
    return;
  }
  // Sign every request to the local server; the password never reaches the page.
  const auth = "Basic " + Buffer.from(`desktop:${password}`).toString("base64");
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: [`${origin}/*`] }, (d, cb) => {
    d.requestHeaders.Authorization = auth;
    cb({ requestHeaders: d.requestHeaders });
  });
  // Deny camera, mic, notifications etc.: the app needs none of them.
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  buildTray();
  const hidden = process.argv.includes("--hidden") || app.getLoginItemSettings().wasOpenedAsHidden;
  if (!hidden) showWindow();
});
