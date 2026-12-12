"use client";
import { useEffect, useState } from "react";
import { api } from "./shared";

interface V { samples: string[]; profile: string }

export default function Voice({ say }: { say: (m: string) => void }) {
  const [v, setV] = useState<V>({ samples: [], profile: "" });
  const [draft, setDraft] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { api<V>("/api/voice").then(setV).catch((e) => say(e.message)); }, [say]);

  async function save(next: V, msg = "Saved") {
    setV(next);
    try { setV(await api<V>("/api/voice", { method: "PUT", body: JSON.stringify(next) })); say(msg); } catch (e) { say((e as Error).message); }
  }
  async function analyze() {
    setBusy(true);
    try { const r = await api<{ profile: string }>("/api/voice/analyze", { method: "POST" }); setV((x) => ({ ...x, profile: r.profile })); say("Voice profile built"); }
    catch (e) { say((e as Error).message); }
    setBusy(false);
  }
  return (<>
    <h1>Voice</h1>
    <p className="lede">Paste your real posts. Every draft, carousel and caption is written to match them. Five to ten is a good start.</p>
    <div className="field"><label htmlFor="vs">Add a post</label>
      <textarea id="vs" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Paste one post exactly as you published it." /></div>
    <div className="row" style={{ marginBottom: 24 }}>
      <button className="btn primary" disabled={!draft.trim()} onClick={() => { save({ ...v, samples: [...v.samples, draft.trim()] }, "Post added"); setDraft(""); }}>Add post</button>
      <button className="btn" disabled={busy || v.samples.length < 2} onClick={analyze}>{busy ? "Analysing…" : "Build voice profile with Claude"}</button>
    </div>
    {v.profile && <div className="field"><label htmlFor="vpf">Voice profile (editable)</label>
      <textarea id="vpf" style={{ minHeight: 200 }} value={v.profile} onChange={(e) => setV({ ...v, profile: e.target.value })} />
      <div><button className="btn" onClick={() => save(v, "Profile saved")}>Save profile</button></div></div>}
    <h2 style={{ fontSize: 16, margin: "24px 0 10px" }}>{v.samples.length} saved post{v.samples.length === 1 ? "" : "s"}</h2>
    <div className="list">{v.samples.map((s, i) => (
      <div key={i} className="card item"><p style={{ WebkitLineClamp: 4 }}>{s}</p>
        <div><button className="btn danger" onClick={() => save({ ...v, samples: v.samples.filter((_, j) => j !== i) }, "Removed")}>Remove</button></div></div>))}
    </div>
  </>);
}
