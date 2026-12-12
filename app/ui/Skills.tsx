"use client";
import { useEffect, useRef, useState } from "react";
import { api } from "./shared";
import type { Seed } from "@/lib/types";

export interface Skill { name: string; description: string; source: string; runnable: boolean; hint: string; note: string }
interface Msg { role: "user" | "assistant"; text: string }
type Filter = "all" | "run" | "code";

/** Grouped by the job you came to do, not by which vendor pack a skill came from. */
const GROUPS: { title: string; names: string[] }[] = [
  { title: "Write a post", names: ["li-post", "linkedin-post-writer", "li-carousel", "li-repurpose", "linkedin-repurposer", "linkedin-interviewer", "linkedin-hook-extractor"] },
  { title: "Fix and review", names: ["li-human", "linkedin-humanizer", "li-audit", "li-profile", "linkedin-profile-optimizer"] },
  { title: "Plan", names: ["li-plan", "linkedin-content-planner", "linkedin-employee-advocacy"] },
  { title: "Engage", names: ["li-comment", "linkedin-comment-drafter", "li-reply", "linkedin-reply-handler", "li-dm", "li-inbox", "linkedin-engager-analytics", "linkedin-thread-monitor"] },
];

export default function Skills({ skills, openComposer, say }: { skills: Skill[]; openComposer: (s: Seed) => void; say: (m: string) => void }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<Skill | null>(null);
  const runCount = skills.filter((s) => s.runnable).length;

  if (open) return <Runner skill={open} back={() => setOpen(null)} openComposer={openComposer} say={say} />;

  const shown = skills
    .filter((s) => filter === "all" || (filter === "run") === s.runnable)
    .filter((s) => (s.name + s.description).toLowerCase().includes(q.toLowerCase()));
  const chip = (f: Filter, label: string) => (
    <button type="button" className={`btn${filter === f ? " primary" : ""}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>{label}</button>
  );
  return (<>
    <h1>Skills</h1>
    <p className="lede">
      {runCount} of {skills.length} LinkedIn skills run right here with your AI engine: pick one, paste your text, get the result.
      All {skills.length} also work in Claude Code by name, with their full tools.
    </p>
    <div className="row" style={{ marginBottom: 14 }}>
      <input aria-label="Search skills" className="input" style={{ maxWidth: 320 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: post, comment, profile…" />
      {chip("all", "All")}{chip("run", "Runs here")}{chip("code", "Claude Code only")}
    </div>
    {[...GROUPS, { title: "Other", names: shown.map((s) => s.name).filter((n) => !GROUPS.some((g) => g.names.includes(n))) }].map((g) => {
      const items = g.names.map((n) => shown.find((s) => s.name === n)).filter((s): s is Skill => !!s);
      if (!items.length) return null;
      return (<section key={g.title}>
        <h2 className="sk-group">{g.title}</h2>
        {items.map((s) => (
          <div key={s.name} className="sk-row">
            <h3>/{s.name}</h3>
            <div><p title={s.description}>{s.description}</p>{!s.runnable && <p className="skill-note">{s.note}</p>}</div>
            {s.runnable
              ? <button className="btn primary" onClick={() => setOpen(s)}>Run</button>
              : <button className="btn" onClick={() => { navigator.clipboard?.writeText(`/${s.name}`); say(`Copied /${s.name} for Claude Code.`); }}>Copy command</button>}
          </div>
        ))}
      </section>);
    })}
    {!shown.length && <p className="lede">No skills match.</p>}
  </>);
}

function Runner({ skill, back, openComposer, say }: { skill: Skill; back: () => void; openComposer: (s: Seed) => void; say: (m: string) => void }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, busy]);

  const send = async () => {
    const text = draft.trim();
    if (!text || busy) return;
    const next: Msg[] = [...msgs, { role: "user", text }];
    setMsgs(next); setDraft(""); setErr(""); setBusy(true);
    try {
      const r = await api<{ text: string }>("/api/skills/run", { method: "POST", body: JSON.stringify({ name: skill.name, messages: next }) });
      setMsgs([...next, { role: "assistant", text: r.text }]);
    } catch (e) {
      setErr((e as Error).message);
      setMsgs(msgs); setDraft(text); // put the text back so nothing is lost
    }
    setBusy(false);
  };
  const reset = () => { setMsgs([]); setDraft(""); setErr(""); inputRef.current?.focus(); };
  const started = msgs.length > 0;

  return (<>
    <button type="button" className="btn" onClick={back} style={{ marginBottom: 16 }}>← All skills</button>
    <h1 className="mono" style={{ fontSize: 24 }}>/{skill.name}</h1>
    <p className="lede" style={{ marginBottom: 8 }}>{skill.description}</p>
    {skill.note && <p className="skill-note" style={{ marginBottom: 16 }}>{skill.note}</p>}

    <div className="convo" aria-live="polite" style={{ marginTop: 20 }}>
      {msgs.map((m, i) => m.role === "user"
        ? <div key={i} className="msg you"><small>You</small><div>{m.text}</div></div>
        : <div key={i} className="msg card">
            <small>/{skill.name}</small>
            <div>{m.text}</div>
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn" onClick={() => { navigator.clipboard?.writeText(m.text); say("Copied."); }}>Copy</button>
              <button className="btn" onClick={() => openComposer({ text: m.text })}>Open in Compose</button>
            </div>
          </div>)}
      {busy && <div className="msg card pending"><small>/{skill.name}</small><div className="lede" style={{ margin: 0 }}>Working… CLI engines can take up to a minute.</div></div>}
      <div ref={endRef} />
    </div>

    <div className="field" style={{ marginTop: 16 }}>
      <label htmlFor="skill-in">{started ? "Reply, answer its question, or ask for changes" : "Your input"}</label>
      <textarea id="skill-in" ref={inputRef} rows={started ? 4 : 10} value={draft} disabled={busy}
        placeholder={started ? "e.g. shorter, punchier hook, more specific…" : skill.hint}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }} />
    </div>
    {err && <p className="skill-err" role="alert">{err}</p>}
    <div className="row">
      <button className="btn primary" onClick={send} disabled={busy || !draft.trim()}>{busy ? "Running…" : started ? "Send" : "Run skill"}</button>
      {started && <button className="btn" onClick={reset} disabled={busy}>Start over</button>}
      <small className="lede" style={{ margin: 0 }}>Ctrl/⌘ + Enter to send. Nothing is posted; you copy what you want.</small>
    </div>
  </>);
}
