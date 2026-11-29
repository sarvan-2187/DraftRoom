"use client";
import { useMemo, useState } from "react";
import { api, uid, useCollection } from "./shared";
import type { Idea, Seed } from "@/lib/types";

const POOL = [
  "What did you ship, fix or finish this week, and what almost went wrong?",
  "What did a customer, colleague or friend say that stuck with you?",
  "What is something you believed a year ago that you now think is wrong?",
  "What took you far longer than it should have, and why?",
  "What number surprised you recently (revenue, time, users, cost)?",
  "What mistake would you warn a newcomer in your field about?",
  "What tool, habit or decision saved you the most time lately?",
  "What do people in your industry say that you disagree with?",
  "Describe a small moment from this week that taught you something.",
  "What question do you keep getting asked, and what is your real answer?",
];

export default function Ideas({ say, open }: { say: (m: string) => void; open: (s: Seed) => void }) {
  const { items, loading, save } = useCollection<Idea>("ideas");
  const day = Math.floor(Date.now() / 86_400_000);
  const questions = useMemo(() => Array.from({ length: 5 }, (_, i) => POOL[(day + i * 2) % POOL.length]), [day]);
  const [answers, setAnswers] = useState<string[]>(["", "", "", "", ""]);
  const [busy, setBusy] = useState(false); const [manual, setManual] = useState("");
  const [filter, setFilter] = useState<"new" | "used" | "dismissed">("new");

  const guard = (fn: () => Promise<unknown>) => fn().catch((e: Error) => say(e.message));
  async function interview() {
    setBusy(true);
    try {
      const text = questions.map((q, i) => (answers[i].trim() ? `Q: ${q}\nA: ${answers[i].trim()}` : "")).filter(Boolean).join("\n\n");
      const r = await api<{ ideas: { idea: string; angle?: string; pillar?: string }[] }>("/api/ai/ideas", { method: "POST", body: JSON.stringify({ answers: text }) });
      await save([...r.ideas.map((x): Idea => ({ id: uid(), text: x.idea, angle: x.angle, pillar: x.pillar, status: "new", createdAt: new Date().toISOString() })), ...items]);
      setAnswers(["", "", "", "", ""]); say(`${r.ideas.length} ideas added`);
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  }
  const set = (id: string, patch: Partial<Idea>) => guard(() => save(items.map((i) => (i.id === id ? { ...i, ...patch } : i))));
  const shown = items.filter((i) => i.status === filter);

  return (<>
    <h1>Ideas</h1>
    <p className="lede">The hard part is having something true to say. Answer a few questions about your week and Claude turns them into post ideas.</p>
    <div className="card" style={{ marginBottom: 24 }}>
      <b>Interview me</b>
      {questions.map((q, i) => (
        <div className="field" key={q} style={{ marginTop: 12, marginBottom: 0 }}><label htmlFor={`q${i}`} style={{ textTransform: "none", letterSpacing: 0, fontSize: 13 }}>{q}</label>
          <textarea id={`q${i}`} style={{ minHeight: 56 }} value={answers[i]} onChange={(e) => setAnswers(answers.map((a, j) => (j === i ? e.target.value : a)))} /></div>))}
      <div className="row" style={{ marginTop: 14 }}><button className="btn primary" disabled={busy || answers.every((a) => !a.trim())} onClick={interview}>{busy ? "Thinking…" : "Turn answers into ideas"}</button>
        <span className="meta">Answer at least one. Specific beats polished.</span></div>
    </div>

    <div className="row" style={{ marginBottom: 12 }}>
      <input className="input" aria-label="Add an idea" style={{ flex: 1, minWidth: 220 }} value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Add your own idea…" />
      <button className="btn" disabled={!manual.trim()} onClick={() => { guard(() => save([{ id: uid(), text: manual.trim(), status: "new", createdAt: new Date().toISOString() }, ...items])); setManual(""); }}>Add</button>
    </div>
    <div className="chips">{(["new", "used", "dismissed"] as const).map((f) => <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f} ({items.filter((i) => i.status === f).length})</button>)}</div>
    {loading ? <p className="lede">Loading…</p> : shown.length === 0 ? <div className="empty">No {filter} ideas.</div> : (
      <div className="list">{shown.map((i) => (
        <article key={i.id} className="card item"><p style={{ WebkitLineClamp: 5 }}>{i.text}</p>
          <div className="meta">{i.pillar && <span className="badge draft">{i.pillar}</span>}{i.angle && <span>{i.angle}</span>}{i.suggestedDate && <span>Suggested {i.suggestedDate}</span>}</div>
          <div className="row">
            <button className="btn primary" onClick={() => { set(i.id, { status: "used" }); open({ idea: i.text + (i.angle ? `. Takeaway: ${i.angle}` : ""), when: i.suggestedDate ? new Date(`${i.suggestedDate}T09:00`).toISOString() : undefined }); }}>Write this</button>
            {i.status !== "dismissed" && <button className="btn" onClick={() => set(i.id, { status: "dismissed" })}>Dismiss</button>}
            {i.status !== "new" && <button className="btn" onClick={() => set(i.id, { status: "new" })}>Restore</button>}
            <button className="btn danger" onClick={() => guard(() => save(items.filter((x) => x.id !== i.id)))}>Delete</button>
          </div></article>))}</div>)}
  </>);
}
