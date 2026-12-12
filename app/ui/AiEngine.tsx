"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./shared";

type Provider = "api" | "claude" | "codex" | "agy" | "copilot" | "opencode" | "grok";
// Headless flags for these CLIs are new and still moving; say so next to them.
const EXPERIMENTAL: Provider[] = ["copilot", "opencode", "grok"];
type Choice = Provider | "auto";
interface State { id: Provider; label: string; installed: boolean; loggedIn: boolean | null; detail: string }
interface Snap { choice: Choice; active: Provider | null; providers: State[]; selfHosted: boolean }

export default function AiEngine({ onChange }: { onChange?: () => void }) {
  const [s, setS] = useState<Snap | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<Record<string, string>>({});

  const load = useCallback((refresh = false) => {
    api<Snap>(`/api/ai-provider${refresh ? "?refresh=1" : ""}`).then(setS).catch((e) => setMsg({ all: String(e.message ?? e) }));
  }, []);
  useEffect(() => { load(); }, [load]);

  const choose = async (choice: Choice) => {
    setBusy("save");
    try { setS(await api<Snap>("/api/ai-provider", { method: "POST", body: JSON.stringify({ choice }) })); onChange?.(); }
    catch (e) { setMsg({ all: (e as Error).message }); }
    setBusy("");
  };
  const test = async (id: Provider) => {
    setBusy(id); setMsg((m) => ({ ...m, [id]: "Testing…" }));
    try {
      const r = await api<{ ok: boolean; reply: string; ms: number }>("/api/ai-provider", { method: "POST", body: JSON.stringify({ test: id }) });
      setMsg((m) => ({ ...m, [id]: r.ok ? `Works (${(r.ms / 1000).toFixed(1)}s).` : `Answered, but oddly: ${r.reply}` }));
      onChange?.();
    } catch (e) { setMsg((m) => ({ ...m, [id]: (e as Error).message })); }
    setBusy("");
  };

  if (!s) return <div className="card"><p className="lede">{msg.all ?? "Checking AI engines…"}</p></div>;
  const ready = (p: State) => p.installed && p.loggedIn !== false;

  return (
    <div className="card">
      <div className="head"><h3 style={{ margin: 0 }}>AI engine</h3><button type="button" className="btn" disabled={!!busy} onClick={() => load(true)}>Re-check</button></div>
      <p className="lede" style={{ margin: "6px 0 4px" }}>
        {s.active ? <>Drafting runs on <b>{s.providers.find((p) => p.id === s.active)?.label}</b>.</> : "No engine is ready yet."}
        {s.selfHosted ? " Any CLI you already sign in to works; it runs in an empty folder with your other secrets hidden." : " On Vercel only the API key works; self-host or use the desktop app for a CLI login."}
      </p>
      <div role="radiogroup" aria-label="AI engine" className="engines">
        <label className="eng">
          <input type="radio" name="ai" checked={s.choice === "auto"} disabled={!!busy} onChange={() => choose("auto")} />
          <div>Automatic<small>The API key if set, otherwise the first signed-in CLI in this list.</small></div>
          <span />
        </label>
        {s.providers.map((p) => (
          <label key={p.id} className="eng">
            <input type="radio" name="ai" checked={s.choice === p.id} disabled={!!busy} onChange={() => choose(p.id)} />
            <div>
              <span className={`dot${ready(p) ? " on" : ""}`} style={{ display: "inline-block", margin: "0 8px 0 0", verticalAlign: 0 }} aria-hidden="true" />
              {p.label}{EXPERIMENTAL.includes(p.id) && <span className="tag">Experimental</span>}
              <small>{p.detail}</small>
              {msg[p.id] && <small role="status">{msg[p.id]}</small>}
            </div>
            {p.installed
              ? <button type="button" className="btn" disabled={!!busy} onClick={(e) => { e.preventDefault(); test(p.id); }}>{busy === p.id ? "Testing…" : "Test"}</button>
              : <span />}
          </label>
        ))}
      </div>
      {msg.all && <p className="err" role="alert">{msg.all}</p>}
    </div>
  );
}
