import { spawn } from "child_process";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { getJson, mutateJson } from "./store";

/**
 * Where text generation runs.
 * - api:    Anthropic Messages API with ANTHROPIC_API_KEY (works everywhere, including Vercel).
 * - claude: the Claude Code CLI with the owner's Claude login (`claude -p`). Self-host only.
 * - codex:  the Codex CLI with the owner's ChatGPT login (`codex exec`). Self-host only.
 * - agy:    the Antigravity CLI with the owner's Google login (`agy -p`). Self-host only.
 * - copilot:  the GitHub Copilot CLI with the owner's GitHub login (`copilot -p`). Self-host only.
 * - opencode: the OpenCode CLI with whatever provider the owner signed in to (`opencode run`). Self-host only.
 * - grok:     the Grok Build CLI (formerly Cursor's agent) with the owner's xAI login (`grok -p`). Self-host only.
 */
export const PROVIDERS = ["api", "claude", "codex", "agy", "copilot", "opencode", "grok"] as const;
/** Newer CLIs whose headless flags are still moving; the UI labels them. */
export const EXPERIMENTAL: readonly Provider[] = ["copilot", "opencode", "grok"];
export type Provider = (typeof PROVIDERS)[number];
export type Choice = Provider | "auto";

export interface ProviderState {
  id: Provider;
  label: string;
  installed: boolean;
  /** null when the CLI has no way to report it without spending a request. */
  loggedIn: boolean | null;
  detail: string;
}

const LABEL: Record<Provider, string> = {
  api: "Anthropic API key",
  claude: "Claude login (Claude Code CLI)",
  codex: "ChatGPT login (Codex CLI)",
  agy: "Google login (Antigravity CLI)",
  copilot: "GitHub login (Copilot CLI)",
  opencode: "OpenCode login (OpenCode CLI)",
  grok: "xAI login (Grok Build CLI)",
};

const BIN = {
  claude: () => process.env.CLAUDE_BIN || "claude",
  codex: () => process.env.CODEX_BIN || "codex",
  agy: () => process.env.AGY_BIN || "agy",
  copilot: () => process.env.COPILOT_BIN || "copilot",
  opencode: () => process.env.OPENCODE_BIN || "opencode",
  grok: () => process.env.GROK_BIN || "grok",
};

const cliAllowed = () => !process.env.VERCEL;
const err = (message: string, code: number) => Object.assign(new Error(message), { code });

// ---------------------------------------------------------------- subprocess

/**
 * The CLIs get a minimal environment: none of the app's own secrets (LinkedIn, GitHub,
 * APP_PASSWORD...) are visible to a model that can read env vars through a tool.
 */
const BASE_ENV = ["PATH", "HOME", "USER", "LANG", "LC_ALL", "TERM", "TMPDIR", "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS",
  "HTTPS_PROXY", "HTTP_PROXY", "NO_PROXY", "https_proxy", "http_proxy", "no_proxy", "NODE_EXTRA_CA_CERTS", "SSL_CERT_FILE"];
const PASS: Record<Exclude<Provider, "api">, string[]> = {
  // ANTHROPIC_API_KEY is deliberately not passed: with it set, Claude Code bills the key instead of the login.
  claude: ["CLAUDE_CODE_OAUTH_TOKEN", "CLAUDE_CONFIG_DIR"],
  codex: ["CODEX_HOME"],
  agy: ["GEMINI_API_KEY", "GOOGLE_GEMINI_BASE_URL", "AGY_ADC_AUTH", "GOOGLE_APPLICATION_CREDENTIALS", "GOOGLE_CLOUD_PROJECT", "GOOGLE_CLOUD_QUOTA_PROJECT", "GOOGLE_CLOUD_LOCATION", "CLOUDSDK_CONFIG"],
  // GITHUB_TOKEN is deliberately not passed: in this app it is the storage token for data/posts.json.
  copilot: ["COPILOT_GITHUB_TOKEN", "GH_TOKEN", "COPILOT_HOME", "COPILOT_MODEL"],
  // OpenCode reads provider keys from its own auth store (opencode auth login), so none are passed here.
  opencode: ["OPENCODE_CONFIG_DIR"],
  grok: ["XAI_API_KEY", "GROK_HOME"],
};

function cliEnv(p: Exclude<Provider, "api">): NodeJS.ProcessEnv {
  const env = {} as NodeJS.ProcessEnv;
  for (const k of [...BASE_ENV, ...PASS[p]]) if (process.env[k] !== undefined) env[k] = process.env[k];
  env.NO_COLOR = "1";
  env.CI = "1";
  if (p === "copilot") env.COPILOT_AUTO_UPDATE = "false";
  if (p === "grok") env.GROK_DISABLE_AUTOUPDATER = "1";
  return env;
}

interface RunResult { code: number | null; stdout: string; stderr: string; timedOut: boolean }

function run(bin: string, args: string[], opts: { input?: string; cwd?: string; env: NodeJS.ProcessEnv; timeoutMs: number }): Promise<RunResult> {
  return new Promise((resolve) => {
    let stdout = "", stderr = "", timedOut = false, done = false;
    const LIMIT = 2_000_000;
    let child;
    try {
      // detached: the CLI gets its own process group, so a timeout can kill everything it started.
      child = spawn(bin, args, { cwd: opts.cwd, env: opts.env, stdio: ["pipe", "pipe", "pipe"], detached: process.platform !== "win32" });
    } catch (e) {
      resolve({ code: -1, stdout: "", stderr: String(e), timedOut: false });
      return;
    }
    const finish = (code: number | null) => { if (!done) { done = true; clearTimeout(timer); resolve({ code, stdout, stderr, timedOut }); } };
    const timer = setTimeout(() => {
      timedOut = true;
      try { if (child.pid && process.platform !== "win32") process.kill(-child.pid, "SIGKILL"); else child.kill("SIGKILL"); } catch { child.kill("SIGKILL"); }
    }, opts.timeoutMs);
    child.stdout.on("data", (d: Buffer) => { if (stdout.length < LIMIT) stdout += d.toString("utf8"); });
    child.stderr.on("data", (d: Buffer) => { if (stderr.length < LIMIT) stderr += d.toString("utf8"); });
    child.on("error", (e) => { stderr += String(e); finish(-1); });
    child.on("close", finish);
    child.stdin.on("error", () => {});
    child.stdin.end(opts.input ?? "");
  });
}

// One CLI run at a time per two slots: each is a full agent process, not a cheap HTTP call.
let active = 0;
const waiting: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= 2) await new Promise<void>((r) => waiting.push(r));
  active++;
  try { return await fn(); } finally { active--; waiting.shift()?.(); }
}

const timeout = () => Number(process.env.AI_CLI_TIMEOUT_MS) || 180_000;

async function inScratch<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  // An empty working directory, so an agent CLI has no project files to read or edit.
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "draftroom-ai-"));
  try { return await fn(dir); } finally { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
}

function failure(p: Provider, r: RunResult): Error {
  if (r.code === -1 && /ENOENT/.test(r.stderr)) return err(`${LABEL[p]}: the \`${BIN[p as keyof typeof BIN]()}\` command is not installed on this server.`, 503);
  if (r.timedOut) return err(`${LABEL[p]} timed out after ${Math.round(timeout() / 1000)}s.`, 504);
  const tail = (r.stderr || r.stdout).trim().split("\n").slice(-3).join(" ").slice(0, 300);
  if (/log ?in|logged in|auth|credential|unauthori[sz]ed|401/i.test(tail)) return err(`${LABEL[p]} is not signed in: ${tail}`, 503);
  return err(`${LABEL[p]} failed (exit ${r.code}): ${tail || "no output"}`, 502);
}

/** The CLIs print one JSON object, normally on the last line; accept it whole or on its last line. */
function parseLastJson<T>(stdout: string): T | null {
  const t = stdout.trim();
  for (const c of [t, t.split("\n").pop() ?? ""]) { try { return JSON.parse(c) as T; } catch { /* try next */ } }
  return null;
}

/** For CLIs without a system-prompt flag, the instructions travel inside the prompt. */
const combined = (system: string, user: string) =>
  `<instructions>\n${system}\n</instructions>\n\n${user}\n\nAnswer directly from the text above. Do not run commands, read files or browse. Reply with the answer only.`;

// ---------------------------------------------------------------- providers

async function viaApi(system: string, user: string, maxTokens: number): Promise<string> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw err("ANTHROPIC_API_KEY is not set.", 503);
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
      max_tokens: maxTokens, system, messages: [{ role: "user", content: user }],
    }),
  });
  if (!res.ok) throw err(`Claude API error (${res.status}): ${(await res.text()).slice(0, 200)}`, 502);
  const data = (await res.json()) as { content: { type: string; text?: string }[] };
  return data.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
}

async function viaClaude(system: string, user: string): Promise<string> {
  return inScratch(async (dir) => {
    const sp = path.join(dir, "system.txt");
    await fs.writeFile(sp, system);
    const args = ["-p", "--output-format", "json", "--tools", "", "--no-session-persistence",
      "--strict-mcp-config", "--setting-sources", "", "--system-prompt-file", sp];
    if (process.env.CLAUDE_CLI_MODEL) args.push("--model", process.env.CLAUDE_CLI_MODEL);
    const r = await run(BIN.claude(), args, { input: user, cwd: dir, env: cliEnv("claude"), timeoutMs: timeout() });
    let out: { result?: string; is_error?: boolean } | null = null;
    out = parseLastJson(r.stdout);
    if (r.code !== 0 || !out || out.is_error) {
      throw out?.result ? failure("claude", { ...r, stderr: out.result }) : failure("claude", r);
    }
    return (out.result ?? "").trim();
  });
}

async function viaCodex(system: string, user: string): Promise<string> {
  return inScratch(async (dir) => {
    const outFile = path.join(dir, "last.txt");
    const args = ["exec", "--skip-git-repo-check", "--ephemeral", "--sandbox", "read-only",
      "--color", "never", "-o", outFile];
    if (process.env.CODEX_CLI_MODEL) args.push("-m", process.env.CODEX_CLI_MODEL);
    args.push("-");
    const r = await run(BIN.codex(), args, { input: combined(system, user), cwd: dir, env: cliEnv("codex"), timeoutMs: timeout() });
    if (r.code !== 0) throw failure("codex", r);
    const text = await fs.readFile(outFile, "utf8").catch(() => "");
    if (!text.trim()) throw failure("codex", { ...r, code: r.code ?? 1 });
    return text.trim();
  });
}

async function viaAgy(system: string, user: string): Promise<string> {
  return inScratch(async (dir) => {
    // agy takes the prompt as an argument; Linux caps one argument at 128 KiB.
    const prompt = combined(system, user);
    if (Buffer.byteLength(prompt) > 120_000) throw err("Prompt too long for the Antigravity CLI. Shorten the input or the voice samples.", 413);
    const args = ["-p", prompt, "--output-format", "json", "--print-timeout", `${Math.round(timeout() / 1000)}s`];
    if (process.env.AGY_CLI_MODEL) args.push("--model", process.env.AGY_CLI_MODEL);
    const r = await run(BIN.agy(), args, { cwd: dir, env: cliEnv("agy"), timeoutMs: timeout() + 10_000 });
    let out: { response?: string; status?: string; error?: string } | null = null;
    out = parseLastJson(r.stdout);
    if (r.code !== 0 || !out || (out.status && out.status !== "SUCCESS")) {
      throw failure("agy", out?.error ? { ...r, stderr: out.error } : r);
    }
    return (out.response ?? "").trim();
  });
}

/** Linux caps one argument at 128 KiB; CLIs that only take the prompt as an argument share this guard. */
function argPrompt(p: Provider, system: string, user: string): string {
  const prompt = combined(system, user);
  if (Buffer.byteLength(prompt) > 120_000) throw err(`Prompt too long for the ${LABEL[p]}. Shorten the input or the voice samples.`, 413);
  return prompt;
}

async function viaCopilot(system: string, user: string): Promise<string> {
  return inScratch(async (dir) => {
    // No --allow-* flags: anything that needs approval is denied in -p mode. The deny list
    // makes that explicit for the tools that could touch files, run commands or go online.
    const args = ["-p", argPrompt("copilot", system, user), "-s", "--no-ask-user", "--no-auto-update",
      "--deny-tool=shell", "--deny-tool=write", "--deny-tool=url", "--deny-tool=memory"];
    if (process.env.COPILOT_CLI_MODEL) args.push("--model", process.env.COPILOT_CLI_MODEL);
    const r = await run(BIN.copilot(), args, { cwd: dir, env: cliEnv("copilot"), timeoutMs: timeout() });
    if (r.code !== 0 || !r.stdout.trim()) throw failure("copilot", { ...r, code: r.code || 1 });
    return r.stdout.trim();
  });
}

/** OpenCode --format json prints one event per line; the answer is the text parts, in order. */
export function opencodeText(stdout: string): { text: string; error: string } {
  let text = "", error = "", events = 0;
  for (const line of stdout.split("\n")) {
    let e: { type?: string; part?: { type?: string; text?: string }; error?: unknown; text?: string } | null = null;
    try { e = JSON.parse(line); } catch { continue; }
    if (!e || typeof e !== "object") continue;
    events++;
    if (e.part?.type === "text" && typeof e.part.text === "string") text += (text ? "\n" : "") + e.part.text;
    else if (e.type === "text" && typeof e.text === "string") text += (text ? "\n" : "") + e.text;
    if (e.type === "error" || e.error) error = typeof e.error === "string" ? e.error : JSON.stringify(e.error ?? e).slice(0, 300);
  }
  // An older build without JSON events: take the plain output.
  if (!events) text = stdout;
  return { text: text.trim(), error };
}

async function viaOpencode(system: string, user: string): Promise<string> {
  return inScratch(async (dir) => {
    // Project config in the empty working dir: deny everything except the answer itself.
    await fs.writeFile(path.join(dir, "opencode.json"), JSON.stringify({
      $schema: "https://opencode.ai/config.json",
      permissions: [{ action: "*", resource: "*", effect: "deny" }],
    }));
    const args = ["run", "--format", "json"];
    if (process.env.OPENCODE_CLI_MODEL) args.push("-m", process.env.OPENCODE_CLI_MODEL);
    args.push(argPrompt("opencode", system, user));
    const r = await run(BIN.opencode(), args, { cwd: dir, env: cliEnv("opencode"), timeoutMs: timeout() });
    const out = opencodeText(r.stdout);
    if (r.code !== 0 || out.error || !out.text) throw failure("opencode", out.error ? { ...r, stderr: out.error } : { ...r, code: r.code || 1 });
    return out.text;
  });
}

async function viaGrok(system: string, user: string): Promise<string> {
  return inScratch(async (dir) => {
    // The prompt goes in a file: grok's headless mode does not read stdin, and a file has no argv limit.
    const pf = path.join(dir, "prompt.txt");
    await fs.writeFile(pf, combined(system, user));
    const args = ["--no-auto-update", "--prompt-file", pf, "--output-format", "json", "--cwd", dir, "--max-turns", "3",
      "--disallowed-tools", "run_terminal_cmd,search_replace,web_search,web_fetch,Agent", "--deny", "Bash"];
    if (process.env.GROK_CLI_MODEL) args.push("-m", process.env.GROK_CLI_MODEL);
    const r = await run(BIN.grok(), args, { cwd: dir, env: cliEnv("grok"), timeoutMs: timeout() });
    const out = parseLastJson<{ type?: string; text?: string; result?: string; message?: string; is_error?: boolean }>(r.stdout);
    const text = out?.text ?? out?.result ?? "";
    if (r.code !== 0 || !out || out.type === "error" || out.is_error || !text.trim()) {
      throw failure("grok", out?.message ? { ...r, stderr: out.message } : { ...r, code: r.code || 1 });
    }
    return text.trim();
  });
}

// ---------------------------------------------------------------- detection

let cache: { at: number; states: ProviderState[] } | null = null;

async function detect(p: Provider): Promise<ProviderState> {
  const base = { id: p, label: LABEL[p] };
  if (p === "api") {
    const ok = !!process.env.ANTHROPIC_API_KEY;
    return { ...base, installed: true, loggedIn: ok, detail: ok ? "ANTHROPIC_API_KEY is set." : "Set ANTHROPIC_API_KEY." };
  }
  if (!cliAllowed()) return { ...base, installed: false, loggedIn: false, detail: "Not available on Vercel. Self-host to use a CLI login." };
  const env = cliEnv(p);
  const t = 15_000;
  if (p === "claude") {
    const r = await run(BIN.claude(), ["auth", "status", "--json"], { env, timeoutMs: t });
    if (r.code === -1) return { ...base, installed: false, loggedIn: false, detail: "Install Claude Code, then run `claude` and sign in (or set CLAUDE_CODE_OAUTH_TOKEN)." };
    let s: { loggedIn?: boolean; authMethod?: string } = {};
    try { s = JSON.parse(r.stdout); } catch { /* old CLI */ }
    const ok = r.code === 0 && s.loggedIn !== false;
    return { ...base, installed: true, loggedIn: ok, detail: ok ? `Signed in${s.authMethod ? ` (${s.authMethod})` : ""}.` : "Run `claude` once and sign in, or set CLAUDE_CODE_OAUTH_TOKEN from `claude setup-token`." };
  }
  if (p === "codex") {
    const r = await run(BIN.codex(), ["login", "status"], { env, timeoutMs: t });
    if (r.code === -1) return { ...base, installed: false, loggedIn: false, detail: "Install the Codex CLI (npm i -g @openai/codex), then `codex login`." };
    const msg = (r.stdout || r.stderr).trim().split("\n").pop() ?? "";
    return { ...base, installed: true, loggedIn: r.code === 0, detail: r.code === 0 ? msg || "Signed in." : "Run `codex login` (or `codex login --device-auth` on a server)." };
  }
  if (p === "agy") {
    const r = await run(BIN.agy(), ["--version"], { env, timeoutMs: t });
    if (r.code === -1) return { ...base, installed: false, loggedIn: false, detail: "Install the Antigravity CLI, then run `agy` once and sign in." };
    return { ...base, installed: r.code === 0, loggedIn: null, detail: "Installed. agy has no login check; Test it to confirm the sign-in works." };
  }
  if (p === "copilot") {
    const r = await run(BIN.copilot(), ["version"], { env, timeoutMs: t });
    if (r.code === -1) return { ...base, installed: false, loggedIn: false, detail: "Install the Copilot CLI (npm i -g @github/copilot), then run `copilot login`." };
    const tok = !!(env.COPILOT_GITHUB_TOKEN || env.GH_TOKEN);
    return { ...base, installed: true, loggedIn: tok ? true : null, detail: tok ? "Token set." : "Installed. Copilot has no login check; run `copilot login` once, then Test it." };
  }
  if (p === "opencode") {
    const r = await run(BIN.opencode(), ["--version"], { env, timeoutMs: t });
    if (r.code === -1) return { ...base, installed: false, loggedIn: false, detail: "Install OpenCode (npm i -g opencode-ai), then `opencode auth login`." };
    return { ...base, installed: r.code === 0, loggedIn: null, detail: "Installed. Uses the provider you signed in to with `opencode auth login`; Test it to confirm." };
  }
  const r = await run(BIN.grok(), ["--version"], { env, timeoutMs: t });
  if (r.code === -1) return { ...base, installed: false, loggedIn: false, detail: "Install Grok Build from x.ai, then `grok login`. Cursor CLI users: `cursor-agent update --channel grok`." };
  const key = !!env.XAI_API_KEY;
  return { ...base, installed: r.code === 0, loggedIn: key ? true : null, detail: key ? "XAI_API_KEY is set." : "Installed. Run `grok login` once (or set XAI_API_KEY), then Test it." };
}

export async function providerStates(fresh = false): Promise<ProviderState[]> {
  if (!fresh && cache && Date.now() - cache.at < 60_000) return cache.states;
  const states = await Promise.all(PROVIDERS.map(detect));
  cache = { at: Date.now(), states };
  return states;
}

// ---------------------------------------------------------------- selection

const SETTINGS = "settings.json";
interface Settings { aiProvider?: Choice }

export async function getChoice(): Promise<Choice> {
  const s = await getJson<Settings>(SETTINGS, {}).catch(() => ({} as Settings));
  const c = s.aiProvider ?? (process.env.AI_PROVIDER as Choice | undefined) ?? "auto";
  return c === "auto" || PROVIDERS.includes(c as Provider) ? c : "auto";
}

export async function setChoice(c: Choice): Promise<void> {
  if (c !== "auto" && !PROVIDERS.includes(c)) throw err("Unknown provider.", 400);
  await mutateJson<Settings, void>(SETTINGS, {}, "set AI provider", (s) => { s.aiProvider = c; });
}

/** auto: the API key if set, then the first signed-in CLI, in PROVIDERS order. */
export async function resolveProvider(): Promise<Provider | null> {
  const c = await getChoice();
  if (c !== "auto") return c;
  if (process.env.ANTHROPIC_API_KEY) return "api";
  if (!cliAllowed()) return null;
  const states = await providerStates();
  return PROVIDERS.filter((p) => p !== "api").find((p) => {
    const s = states.find((x) => x.id === p)!;
    return s.installed && s.loggedIn !== false;
  }) ?? null;
}

export async function ask(system: string, user: string, maxTokens = 1500, only?: Provider): Promise<string> {
  const p = only ?? (await resolveProvider());
  if (!p) throw err("No AI is set up. Set ANTHROPIC_API_KEY, or self-host and sign in to one of the AI CLIs (see Setup).", 503);
  if (p === "api") return viaApi(system, user, maxTokens);
  if (!cliAllowed()) throw err(`${LABEL[p]} only works when self-hosted. Choose the API key on Vercel.`, 503);
  const fn = { claude: viaClaude, codex: viaCodex, agy: viaAgy, copilot: viaCopilot, opencode: viaOpencode, grok: viaGrok }[p];
  const text = await slot(() => fn(system, user));
  if (!text) throw err(`${LABEL[p]} returned an empty answer.`, 502);
  return text;
}
