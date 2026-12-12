"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "./shared";

type Provider = "api" | "claude" | "codex" | "agy";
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
    } catch (e) { setMsg((m) => ({ ...m, [id]: (e as Error).message })); }
    setBusy("");
  };

  if (!s) return <div className="card"><p className="lede">{msg.all ?? "Checking AI engines…"}</p></div>;
  const ready = (p: State) => p.installed && p.loggedIn !== false;

  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>AI engine</h3>
      <p className="lede" style={{ marginTop: 0 }}>
        {s.active ? <>Drafting runs on <b>{s.providers.find((p) => p.id === s.active)?.label}</b>.</> : "No engine is ready yet."}
        {s.selfHosted ? " Self-hosted: your Claude, ChatGPT or Google login works through its CLI." : " On Vercel only the API key works; self-host to use a CLI login."}
      </p>
      <div role="radiogroup" aria-label="AI engine">
        <label className="check" style={{ cursor: "pointer" }}>
          <input type="radio" name="ai" checked={s.choice === "auto"} disabled={!!busy} onChange={() => choose("auto")} />
          <div>Automatic<small>API key if set, otherwise the first signed-in CLI: Claude, then Codex, then Antigravity.</small></div>
        </label>
        {s.providers.map((p) => (
          <label key={p.id} className="check" style={{ cursor: "pointer" }}>
            <input type="radio" name="ai" checked={s.choice === p.id} disabled={!!busy} onChange={() => choose(p.id)} />
            <div>
              <span className={`dot${ready(p) ? " on" : ""}`} style={{ display: "inline-block", marginRight: 8, marginTop: 0 }} />
              {p.label}
              <small>{p.detail}</small>
              {msg[p.id] && <small role="status">{msg[p.id]}</small>}
              {p.installed && (
                <button type="button" className="btn" style={{ marginTop: 6 }} disabled={!!busy} onClick={(e) => { e.preventDefault(); test(p.id); }}>
                  {busy === p.id ? "Testing…" : "Test"}
                </button>
              )}
            </div>
          </label>
        ))}
      </div>
      {msg.all && <p className="lede" role="alert">{msg.all}</p>}
      <button type="button" className="btn" disabled={!!busy} onClick={() => load(true)}>Re-check</button>
    </div>
  );
}
