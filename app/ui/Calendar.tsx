"use client";
import { useMemo, useState } from "react";
import { api, uid, useCollection } from "./shared";
import type { Idea, Post, Seed } from "@/lib/types";

interface PlanItem { date: string; pillar: string; topic: string; hook: string }
const pad = (n: number) => String(n).padStart(2, "0");
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export default function Calendar({ posts, reload, say, open }: { posts: Post[]; reload: () => void; say: (m: string) => void; open: (s: Seed, post?: Post) => void }) {
  const [month, setMonth] = useState(() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; });
  const ideas = useCollection<Idea>("ideas");
  const [pillars, setPillars] = useState(""); const [perWeek, setPerWeek] = useState(3);
  const [plan, setPlan] = useState<PlanItem[]>([]); const [busy, setBusy] = useState(false);

  const cells = useMemo(() => {
    const first = new Date(month); const start = new Date(first); start.setDate(1 - ((first.getDay() + 6) % 7)); // Monday start
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  }, [month]);
  const byDay = useMemo(() => {
    const m = new Map<string, Post[]>();
    for (const p of posts) { const iso = p.status === "published" ? p.publishedAt ?? p.scheduledAt : p.scheduledAt; if (!iso) continue; const k = key(new Date(iso)); m.set(k, [...(m.get(k) ?? []), p]); }
    return m;
  }, [posts]);
  const today = key(new Date());

  async function drop(e: React.DragEvent, day: Date) {
    e.preventDefault();
    const p = posts.find((x) => x.id === e.dataTransfer.getData("text/plain"));
    if (!p || p.status === "published" || p.status === "publishing") return;
    const t = p.scheduledAt ? new Date(p.scheduledAt) : null;
    const next = new Date(day); next.setHours(t ? t.getHours() : 9, t ? t.getMinutes() : 0, 0, 0);
    try { await api(`/api/posts/${p.id}`, { method: "PATCH", body: JSON.stringify({ scheduledAt: next.toISOString() }) }); say("Rescheduled"); reload(); }
    catch (e) { say((e as Error).message); }
  }

  async function makePlan() {
    setBusy(true);
    try {
      const r = await api<{ items: PlanItem[] }>("/api/ai/plan", { method: "POST", body: JSON.stringify({ pillars, perWeek, start: key(new Date()), ideas: ideas.items.filter((i) => i.status === "new").slice(0, 12).map((i) => i.text).join("\n") }) });
      setPlan(r.items);
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  }
  async function planToIdeas() {
    try {
      await ideas.save([...plan.map((p): Idea => ({ id: uid(), text: p.topic, angle: p.hook, pillar: p.pillar, suggestedDate: p.date, status: "new", createdAt: new Date().toISOString() })), ...ideas.items]);
      say("Saved to idea bank");
    } catch (e) { say((e as Error).message); }
  }
  const whenFor = (date: string) => { const d = new Date(`${date}T09:00`); return isNaN(+d) ? undefined : d.toISOString(); };

  return (<>
    <h1>Calendar</h1>
    <p className="lede">Drag a post to another day to reschedule it. Time of day is kept; unscheduled posts land at 09:00.</p>
    <div className="row" style={{ marginBottom: 12 }}>
      <button className="btn" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month">←</button>
      <b style={{ minWidth: 150, textAlign: "center" }}>{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</b>
      <button className="btn" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month">→</button>
      <button className="btn" onClick={() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); setMonth(d); }}>Today</button>
    </div>
    <div className="cal" role="grid">
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="cal-h">{d}</div>)}
      {cells.map((d) => {
        const k = key(d); const list = byDay.get(k) ?? [];
        return (
          <div key={k} className={`cal-d${d.getMonth() !== month.getMonth() ? " out" : ""}${k === today ? " today" : ""}`}
            onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }} onDrop={(e) => drop(e, d)}>
            <button className="cal-n" aria-label={`New post on ${d.toDateString()}`} onClick={() => open({ when: new Date(`${k}T09:00`).toISOString() })}>{d.getDate()}</button>
            {list.map((p) => (
              <div key={p.id} role="button" tabIndex={0} className={`cal-p ${p.status}`} draggable={p.status !== "published" && p.status !== "publishing"}
                onDragStart={(e) => { e.dataTransfer.setData("text/plain", p.id); e.dataTransfer.effectAllowed = "move"; }} onClick={() => open({}, p)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open({}, p); } }} title={p.text.slice(0, 200)}>{p.text.split("\n")[0].slice(0, 26)}</div>
            ))}
          </div>
        );
      })}
    </div>

    <h2 style={{ fontSize: 18, margin: "32px 0 6px" }}>Plan my week</h2>
    <p className="lede">Claude picks topics and hooks from your pillars and idea bank. Nothing is created until you choose.</p>
    <div className="studio-grid">
      <div>
        <div className="field"><label htmlFor="pil">Content pillars (one per line)</label>
          <textarea id="pil" style={{ minHeight: 100 }} value={pillars} onChange={(e) => setPillars(e.target.value)} placeholder={"Lessons from building\nBehind the scenes\nOpinions on my industry"} /></div>
        <div className="row">
          <div className="field" style={{ margin: 0 }}><label htmlFor="pw">Posts per week</label><input id="pw" type="number" min={1} max={7} className="input" style={{ width: 90 }} value={perWeek} onChange={(e) => setPerWeek(+e.target.value)} /></div>
          <button className="btn primary" style={{ alignSelf: "end" }} disabled={busy || !pillars.trim()} onClick={makePlan}>{busy ? "Planning…" : "Plan the week"}</button>
        </div>
      </div>
      {plan.length > 0 && <div className="card"><div className="list">{plan.map((p, i) => (
        <div key={i} className="item"><div className="meta"><span className="badge draft">{p.pillar}</span><span>{new Date(`${p.date}T00:00`).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span></div>
          <b style={{ fontSize: 14 }}>{p.hook}</b><span className="meta">{p.topic}</span>
          <div><button className="btn" onClick={() => open({ idea: `${p.topic}. Opening idea: ${p.hook}`, when: whenFor(p.date) })}>Write this</button></div></div>))}
        <button className="btn" onClick={planToIdeas}>Save all to idea bank</button></div></div>}
    </div>
  </>);
}
