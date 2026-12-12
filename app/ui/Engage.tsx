"use client";
import { useState } from "react";
import { api, copy } from "./shared";

export default function Engage({ say }: { say: (m: string) => void }) {
  const [post, setPost] = useState(""); const [angle, setAngle] = useState("");
  const [out, setOut] = useState<{ style: string; text: string }[]>([]); const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try { setOut((await api<{ comments: { style: string; text: string }[] }>("/api/ai/comments", { method: "POST", body: JSON.stringify({ post, angle }) })).comments); }
    catch (e) { say((e as Error).message); }
    setBusy(false);
  }
  return (<>
    <h1>Engage</h1>
    <p className="lede">Drafts comments for you to read, edit and post yourself. This tool never comments on LinkedIn for you.</p>
    <div className="studio-grid">
      <div>
        <div className="field"><label htmlFor="ep">Paste the post you are replying to</label><textarea id="ep" value={post} onChange={(e) => setPost(e.target.value)} /></div>
        <div className="field"><label htmlFor="ea">Your angle (optional)</label><input id="ea" className="input" value={angle} onChange={(e) => setAngle(e.target.value)} placeholder="e.g. I ran into this at my last job; I disagree with point 2" /></div>
        <button className="btn primary" disabled={busy || !post.trim()} onClick={go}>{busy ? "Drafting…" : "Draft 3 comments"}</button>
      </div>
      <div className="list">{out.map((c, i) => (
        <div key={i} className="card item"><span className="badge draft" style={{ width: "fit-content" }}>{c.style}</span><p style={{ WebkitLineClamp: 8 }}>{c.text}</p>
          <div><button className="btn" onClick={() => copy(c.text, say, "Comment copied")}>Copy</button></div></div>))}</div>
    </div>
    <p className="lede" style={{ marginTop: 16 }}>You paste the post because LinkedIn doesn&apos;t allow server-side fetching of posts, and scraping it risks your account.</p>
  </>);
}
