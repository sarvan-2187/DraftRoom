"use client";
import { useState } from "react";
import { uid, useCollection } from "./shared";
import type { Seed, SwipeItem } from "@/lib/types";

const STARTERS: Pick<SwipeItem, "title" | "text">[] = [
  { title: "Lesson from a mistake", text: "I {{what went wrong}}.\n\nIt cost me {{specific cost: time, money, trust}}.\n\nHere is what I do now:\n\n1. {{change 1}}\n2. {{change 2}}\n3. {{change 3}}\n\nWhat is a mistake that taught you more than any win?" },
  { title: "Contrarian take", text: "Most people say {{common belief}}.\n\nI think that is backwards.\n\n{{your evidence: a number or a story}}\n\nThe better rule: {{your rule}}.\n\nWhere do you disagree?" },
  { title: "Before and after", text: "{{Number}} months ago: {{where you were}}.\n\nToday: {{where you are}}.\n\nWhat changed:\n\n{{change 1}}\n{{change 2}}\n{{change 3}}\n\nThe one I would do first: {{pick one}}." },
  { title: "Customer story", text: "A {{type of person}} told me: \"{{real quote}}\"\n\nI had never thought about {{thing}} that way.\n\nSo I {{what you did}}.\n\nResult: {{specific result}}.\n\nWhat is the best thing a customer has taught you?" },
];

export default function Library({ say, open }: { say: (m: string) => void; open: (s: Seed) => void }) {
  const { items, loading, save } = useCollection<SwipeItem>("swipe");
  const [title, setTitle] = useState(""); const [text, setText] = useState(""); const [kind, setKind] = useState<"post" | "template">("template");
  const [filter, setFilter] = useState<"all" | "post" | "template">("all");
  const go = (fn: () => Promise<unknown>) => fn().catch((e: Error) => say(e.message));
  const shown = items.filter((i) => filter === "all" || i.kind === filter);

  return (<>
    <h1>Library</h1>
    <p className="lede">Your own best posts and reusable templates. Fill-in spots look like <code>{"{{this}}"}</code>, and a post containing one can&apos;t be approved until you replace it.</p>
    <div className="studio-grid">
      <div>
        <div className="field"><label htmlFor="lt">Title</label><input id="lt" className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div className="field"><label htmlFor="lx">Text</label><textarea id="lx" value={text} onChange={(e) => setText(e.target.value)} /></div>
        <div className="row">
          <select aria-label="Kind" className="input" value={kind} onChange={(e) => setKind(e.target.value as "post" | "template")}><option value="template">Template</option><option value="post">Post that worked</option></select>
          <button className="btn primary" disabled={!title.trim() || !text.trim()} onClick={() => { go(() => save([{ id: uid(), title: title.trim(), kind, text: text.trim(), createdAt: new Date().toISOString() }, ...items])); setTitle(""); setText(""); }}>Save</button>
          {!loading && items.length === 0 && <button className="btn" onClick={() => go(() => save(STARTERS.map((s) => ({ ...s, id: uid(), kind: "template" as const, createdAt: new Date().toISOString() }))))}>Add 4 starter templates</button>}
        </div>
      </div>
      <div />
    </div>
    <div className="chips" style={{ marginTop: 24 }}>{(["all", "post", "template"] as const).map((f) => <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>)}</div>
    {shown.length === 0 ? <div className="empty">Nothing saved yet. Save posts from the composer, or add templates here.</div> : (
      <div className="skills">{shown.map((i) => (
        <article key={i.id} className="card skill"><h3 style={{ fontFamily: "var(--font-sans)", fontSize: 15 }}>{i.title}</h3><p style={{ WebkitLineClamp: 6, whiteSpace: "pre-wrap" }}>{i.text}</p>
          <div className="meta"><span className="badge draft">{i.kind}</span>
            <button className="btn" onClick={() => open({ text: i.text })}>Use</button>
            <button className="btn danger" onClick={() => go(() => save(items.filter((x) => x.id !== i.id)))}>Delete</button></div></article>))}</div>)}
  </>);
}
