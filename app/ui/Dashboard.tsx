"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addToCollection, api, uid } from "./shared";
import { scoreText, cleanTypography } from "@/lib/humanize";
import { hasPlaceholder, type Post, type Seed, type Status } from "@/lib/types";
import dynamic from "next/dynamic";
import Logo from "./Logo";
import Tour, { STEPS, setDismissed, useTourState } from "./Tour";
import type { Skill } from "./Skills";

// Only Queue and Compose load up front; every other screen loads the first time it is opened.
const wait = () => <p className="lede">Loading…</p>;
const Studio = dynamic(() => import("./Studio"), { loading: wait });
const Voice = dynamic(() => import("./Voice"), { loading: wait });
const Calendar = dynamic(() => import("./Calendar"), { loading: wait });
const Ideas = dynamic(() => import("./Ideas"), { loading: wait });
const Engage = dynamic(() => import("./Engage"), { loading: wait });
const Library = dynamic(() => import("./Library"), { loading: wait });
const Insights = dynamic(() => import("./Insights"), { loading: wait });
const Skills = dynamic(() => import("./Skills"), { loading: wait });
const AiEngine = dynamic(() => import("./AiEngine"), { loading: () => <div className="card"><p className="lede">Checking AI engines…</p></div> });
import { STYLES, applyStyle } from "@/lib/unicode";

interface Health {
  password: boolean; cron: boolean; storage: string; claude: boolean; ai: string | null;
  linkedin: { ok: boolean; name?: string; error?: string }; media: boolean;
}
type View = "queue" | "calendar" | "compose" | "studio" | "ideas" | "engage" | "library" | "insights" | "voice" | "skills" | "setup";
const MORE: View[] = ["library", "engage", "setup"];
const ENGINE: Record<string, string> = { api: "API key", claude: "Claude login", codex: "ChatGPT login", agy: "Google login", copilot: "Copilot login", opencode: "OpenCode", grok: "Grok login" };
const rel = (iso: string) => {
  const m = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  if (m < 1) return "due now";
  if (m < 60) return `in ${m} min`;
  const h = Math.round(m / 60);
  return h < 48 ? `in ${h} hour${h === 1 ? "" : "s"}` : `in ${Math.round(h / 24)} days`;
};

const MAX = 3000;
const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Not scheduled";
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

export default function Dashboard({ skills }: { skills: Skill[] }) {
  const [view, setView] = useState<View>("queue");
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Post | null>(null);
  const [seed, setSeed] = useState<Seed>({});
  const [seedN, setSeedN] = useState(0);
  const openComposer = useCallback((sd: Seed, post?: Post) => { setEditing(post ?? null); setSeed(sd); setSeedN((n) => n + 1); setView("compose"); }, []);
  const [toast, setToast] = useState("");

  const [ping, setPing] = useState(0);
  const [health, setHealth] = useState<Health | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [tourView, setTourView] = useState<string | null>(null);
  const [tourKey, setTourKey] = useState(0);
  // Every toast follows a real action (saved, approved, tested...), so it doubles as the cue to re-read progress.
  const say = useCallback((m: string) => { setToast(m); setPing((n) => n + 1); setTimeout(() => setToast(""), 4000); }, []);
  useEffect(() => { api<Health>("/api/status").then(setHealth).catch(() => {}); }, [ping]);
  const load = useCallback(async () => {
    try { setPosts(await api<Post[]>("/api/posts")); } catch (e) { say((e as Error).message); }
    setLoading(false);
  }, [say]);
  useEffect(() => { load(); }, [load]);

  const queued = posts.filter((p) => p.status === "approved").length;
  const go = useCallback((v: string) => { setView(v as View); if (v !== "compose") setEditing(null); }, []);
  const nav = (v: View, label: string, badge?: string | number) => (
    <button className="nav" data-tour={v} aria-current={view === v || (v === "queue" && view === "calendar") ? "page" : undefined} onClick={() => go(v)}>
      <span>{label}</span>{badge !== undefined && <small>{badge}</small>}
    </button>
  );
  const showMore = moreOpen || MORE.includes(view) || MORE.includes(tourView as View);

  return (
    <div className="shell">
      <aside className="side">
        <div className="brand"><Logo size={22} /> Draftroom</div>
        <div className="nav-h">Write</div>
        {nav("queue", "Queue", queued || undefined)}
        {nav("compose", editing ? "Edit post" : "Compose")}
        {nav("ideas", "Ideas")}
        {nav("studio", "Studio")}
        <div className="nav-h">Improve</div>
        {nav("voice", "Voice")}
        {nav("skills", "Skills", skills.length)}
        {nav("insights", "Insights")}
        <button className="more-btn" aria-expanded={showMore} aria-controls="more-items" onClick={() => setMoreOpen(!showMore)}>
          <span>More</span><span aria-hidden="true">{showMore ? "−" : "+"}</span>
        </button>
        <div id="more-items" className="more-items" hidden={!showMore}>
          {nav("library", "Library")}
          {nav("engage", "Engage")}
          {nav("setup", "Setup")}
        </div>
        {health && <div className="side-foot" aria-label="Status">
          <span><span className={`dot${health.ai ? " on" : ""}`} />{health.ai ? ENGINE[health.ai] ?? health.ai : "No AI engine"}</span>
          <span><span className={`dot${health.linkedin.ok ? " on" : ""}`} />{health.linkedin.ok ? "LinkedIn connected" : "LinkedIn not connected"}</span>
        </div>}
      </aside>
      <main className="main">
        {(view === "queue" || view === "calendar") && <div className="head">
          <h1>Queue</h1>
          <div className="row">
            <div className="seg" role="group" aria-label="Queue view">
              <button aria-pressed={view === "queue"} onClick={() => setView("queue")}>List</button>
              <button aria-pressed={view === "calendar"} onClick={() => setView("calendar")}>Calendar</button>
            </div>
            <button className="btn primary" onClick={() => openComposer({})}>New post</button>
          </div>
        </div>}
        {view === "queue" && <Queue posts={posts} loading={loading} reload={load} say={say} edit={(p) => openComposer({}, p)} />}
        {view === "calendar" && <Calendar posts={posts} reload={load} say={say} open={openComposer} />}
        {view === "ideas" && <Ideas say={say} open={openComposer} />}
        {view === "engage" && <Engage say={say} />}
        {view === "library" && <Library say={say} open={openComposer} />}
        {view === "insights" && <Insights posts={posts} say={say} />}
        {view === "studio" && <Studio say={say} onCompose={(t) => openComposer({ text: t })} />}
        {view === "voice" && <Voice say={say} />}
        {view === "compose" && <Composer key={`${editing?.id ?? "new"}-${seedN}`} post={editing} seed={seed} say={say}
          done={() => { setEditing(null); setSeed({}); setView("queue"); load(); }} />}
        {view === "skills" && <Skills skills={skills} openComposer={openComposer} say={say} />}
        {view === "setup" && <Setup ping={ping} refresh={() => setPing((n) => n + 1)}
          replay={() => setDismissed(false).then(() => { setTourKey((k) => k + 1); setPing((n) => n + 1); }, (e: Error) => say(e.message))} />}
      </main>
      <Tour key={tourKey} view={view} ping={ping} go={go} onStep={setTourView} />
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

function Queue({ posts, loading, reload, say, edit }: { posts: Post[]; loading: boolean; reload: () => void; say: (m: string) => void; edit: (p: Post) => void }) {
  const [filter, setFilter] = useState<"all" | Status>("all");
  const [busy, setBusy] = useState("");
  const shown = useMemo(() => posts
    .filter((p) => filter === "all" || p.status === filter)
    .sort((a, b) => (a.scheduledAt ?? "9").localeCompare(b.scheduledAt ?? "9")), [posts, filter]);

  // The next approved post to go out gets the big slot; it isn't repeated in the list below.
  const next = useMemo(() => posts
    .filter((p) => p.status === "approved" && p.scheduledAt && new Date(p.scheduledAt).getTime() > Date.now() - 60_000)
    .sort((a, b) => a.scheduledAt!.localeCompare(b.scheduledAt!))[0] ?? null, [posts]);
  const rest = shown.filter((p) => p !== next);

  async function act(id: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(id);
    try { await fn(); say(ok); } catch (e) { say((e as Error).message); }
    setBusy(""); reload();
  }

  return (<>
    <p className="lede">Only <b>approved</b> posts are published, and only when their time arrives. Drafts never go out.</p>
    {next && (filter === "all" || filter === "approved") && <section className="next" aria-label="Next post">
      <span className="next-h">Next to go out</span>
      <div className="when">{new Date(next.scheduledAt!).toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}<small>{rel(next.scheduledAt!)}</small></div>
      <div className="txt">{next.text.split("\n").slice(0, 3).join("\n")}{next.text.split("\n").length > 3 && <span className="more"> … see more</span>}</div>
      <div className="row">
        <button className="btn" onClick={() => edit(next)}>Edit</button>
        <button className="btn" disabled={busy === next.id} onClick={() => act(next.id, () => api(`/api/posts/${next.id}`, { method: "PATCH", body: JSON.stringify({ status: "draft" }) }), "Moved back to drafts")}>Unapprove</button>
      </div>
    </section>}
    <div className="chips">
      {(["all", "draft", "approved", "published", "failed"] as const).map((f) => (
        <button key={f} className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
      ))}
    </div>
    {loading ? <p className="lede">Loading…</p> : rest.length === 0 ? (
      <div className="empty">{next ? "Nothing else queued." : filter === "all" ? "No posts yet. Press New post, or start from an idea in Ideas." : `No ${filter} posts.`}</div>
    ) : (
      <div className="list">{rest.map((p) => (
        <article key={p.id} className="card item">
          <p>{p.text}</p>
          <div className="meta">
            <span className={`badge ${p.status}`}>{p.status}</span>
            <span>{p.status === "published" ? `Published ${fmt(p.publishedAt ?? null)}` : fmt(p.scheduledAt)}</span>
            {p.url && <a href={p.url} target="_blank" rel="noreferrer">View on LinkedIn</a>}
          </div>
          {p.error && <div className="err">{p.error}</div>}
          {p.status !== "published" && p.status !== "publishing" && (
            <div className="row">
              <button className="btn" onClick={() => edit(p)}>Edit</button>
              {p.status === "approved"
                ? <button className="btn" disabled={busy === p.id} onClick={() => act(p.id, () => api(`/api/posts/${p.id}`, { method: "PATCH", body: JSON.stringify({ status: "draft" }) }), "Moved back to drafts")}>Unapprove</button>
                : <button className="btn" disabled={busy === p.id || !p.scheduledAt} title={p.scheduledAt ? "" : "Set a time in Edit first"} onClick={() => act(p.id, () => api(`/api/posts/${p.id}`, { method: "PATCH", body: JSON.stringify({ status: "approved" }) }), "Approved and scheduled")}>Approve</button>}
              <button className="btn primary" disabled={busy === p.id} onClick={() => { if (confirm("Publish this to LinkedIn right now? This is public.")) act(p.id, () => api(`/api/posts/${p.id}/publish`, { method: "POST" }), "Published"); }}>Publish now</button>
              <button className="btn danger" disabled={busy === p.id} onClick={() => { if (confirm("Delete this post?")) act(p.id, () => api(`/api/posts/${p.id}`, { method: "DELETE" }), "Deleted"); }}>Delete</button>
            </div>
          )}
        </article>
      ))}</div>
    )}
  </>);
}

function Composer({ post, seed, say, done }: { post: Post | null; seed: Seed; say: (m: string) => void; done: () => void }) {
  const [text, setText] = useState(post?.text ?? seed.text ?? "");
  const ta = useRef<HTMLTextAreaElement>(null);
  const [when, setWhen] = useState(toLocalInput(post?.scheduledAt ?? seed.when ?? null));
  const [idea, setIdea] = useState(seed.idea ?? "");
  const [hooks, setHooks] = useState<{ formula: string; hook: string }[]>([]);
  const [hookBusy, setHookBusy] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [saving, setSaving] = useState(false);
  const chars = [...text].length;
  const over = chars > MAX;

  async function draft() {
    setDrafting(true);
    try { setText((await api<{ text: string }>("/api/draft", { method: "POST", body: JSON.stringify({ idea }) })).text); }
    catch (e) { say((e as Error).message); }
    setDrafting(false);
  }
  async function getHooks() {
    setHookBusy(true);
    try { setHooks((await api<{ hooks: { formula: string; hook: string }[] }>("/api/ai/hooks", { method: "POST", body: JSON.stringify({ text: text.trim() || idea }) })).hooks); }
    catch (e) { say((e as Error).message); }
    setHookBusy(false);
  }
  const useHook = (h: string) => { const nl = text.indexOf("\n"); setText(nl >= 0 ? h + text.slice(nl) : h); setHooks([]); };
  const placeholder = hasPlaceholder(text);
  function style(id: string) {
    const el = ta.current; if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    if (a === b) { say("Select some text first."); return; }
    const out = applyStyle(text.slice(a, b), id);
    setText(text.slice(0, a) + out + text.slice(b));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a, a + out.length); });
  }
  async function save(approve: boolean) {
    setSaving(true);
    const scheduledAt = when ? new Date(when).toISOString() : null;
    try {
      if (post) await api(`/api/posts/${post.id}`, { method: "PATCH", body: JSON.stringify({ text, scheduledAt, status: approve ? "approved" : "draft" }) });
      else await api("/api/posts", { method: "POST", body: JSON.stringify({ text, scheduledAt, approve }) });
      say(approve ? "Approved and scheduled" : "Draft saved"); done();
    } catch (e) { say((e as Error).message); }
    setSaving(false);
  }
  const firstBreak = text.length > 210;

  return (<>
    <h1>{post ? "Edit post" : "Compose"}</h1>
    <p className="lede">Write it yourself or give Claude the raw idea. Nothing publishes until you approve it.</p>
    <div className="compose">
      <div>
        <div className="field">
          <label htmlFor="idea">Raw idea (optional)</label>
          <div className="row">
            <input id="idea" className="input" style={{ flex: 1, minWidth: 200 }} value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="What happened, to whom, and what did it cost or return?" />
            <button className="btn" disabled={drafting || !idea.trim()} onClick={draft}>{drafting ? "Drafting…" : "Draft with Claude"}</button>
          </div>
        </div>
        <div className="field">
          <label htmlFor="text">Post</label>
          <div className="fmt" role="toolbar" aria-label="Text formatting">
            <button type="button" className="btn" onClick={() => style("plain")}>Plain</button>
            {STYLES.map((x) => <button type="button" key={x.id} className="btn" title={x.label} aria-label={x.label} onClick={() => style(x.id)}><span className="g">{x.sample}</span> {x.label}</button>)}
            <button type="button" className="btn" onClick={() => style("underline")}>U&#818;nderline</button>
            <button type="button" className="btn" onClick={() => style("strike")}>S&#822;trike</button>
          </div>
          <textarea id="text" ref={ta} value={text} onChange={(e) => setText(e.target.value)} />
          <span className="count">Select text, then pick a style. Styled letters look bold/italic in the feed but screen readers spell them out and search can&apos;t index them, so keep it to a few words.</span>
          <span className={`count${over ? " over" : ""}`}>{chars} / {MAX}</span>
        </div>
        <div className="row">
          <button type="button" className="btn" disabled={hookBusy || !(text.trim() || idea.trim())} onClick={getHooks}>{hookBusy ? "Thinking…" : "3 alternative hooks"}</button>
          <button type="button" className="btn" disabled={!text.trim()} onClick={() => addToCollection("swipe", { id: uid(), title: text.split("\n")[0].slice(0, 50), kind: "post", text, createdAt: new Date().toISOString() }).then(() => say("Saved to Library"), (e: Error) => say(e.message))}>Save to Library</button>
        </div>
        {hooks.length > 0 && <div className="hooks">{hooks.map((h, i) => <button type="button" key={i} className="hook" onClick={() => useHook(h.hook)}>{h.hook}<small>{h.formula}</small></button>)}</div>}
        <AiCheck text={text} onClean={() => setText(cleanTypography(text))} />
        {placeholder && <p className="err" role="alert" style={{ margin: "12px 0 0" }}>This post still has {"{{placeholders}}"} or [add: …] markers. It can be saved as a draft but not approved or published.</p>}
        <div className="field" style={{ marginTop: 14 }}>
          <label htmlFor="when">Publish at (your local time)</label>
          <input id="when" type="datetime-local" className="input" style={{ maxWidth: 260 }} value={when} onChange={(e) => setWhen(e.target.value)} />
        </div>
        <div className="row">
          <button className="btn" disabled={saving || !text.trim() || over} onClick={() => save(false)}>Save draft</button>
          <button className="btn primary" disabled={saving || !text.trim() || over || !when || placeholder} onClick={() => save(true)}>Approve &amp; schedule</button>
        </div>
      </div>
      <div className="card" aria-label="LinkedIn preview">
        <div className="li-head"><div className="avatar" /><div><b>You</b><span>Just now · Public</span></div></div>
        <div className="li-preview">
          {text ? <>{firstBreak ? text.slice(0, 210) : text}{firstBreak && <span className="more">… see more</span>}</> : <span className="more">Your post preview appears here.</span>}
        </div>
      </div>
    </div>
  </>);
}

function AiCheck({ text, onClean }: { text: string; onClean: () => void }) {
  const r = useMemo(() => (text.trim().length >= 60 ? scoreText(text) : null), [text]);
  if (!r) return null;
  const tone = (n: number) => (n >= 70 ? "" : n >= 50 ? "mid" : "low");
  const dirty = cleanTypography(text) !== text;
  return (
    <div className="aitell" aria-label="AI-tell check">
      <div className="hd"><b>Sounds human? {Math.round(r.score)}/100 <span className={`badge ${r.verdict === "PASS" ? "published" : r.verdict === "REVIEW" ? "publishing" : "failed"}`}>{r.verdict}</span></b>
        {dirty && <button type="button" className="btn" onClick={onClean}>Fix typography</button>}</div>
      {r.checks.map((c) => <div className="ck" key={c.name} title={c.detail}><span>{c.name}</span><div className="meter"><i className={tone(c.score)} style={{ width: `${c.score}%` }} /></div></div>)}
      {r.stock.length > 0 && <p className="meta" style={{ margin: "8px 0 0" }}>Stock words: {r.stock.slice(0, 6).join(", ")}</p>}
      {r.tells.map((t) => <p key={t.name} className="meta" style={{ margin: "4px 0 0" }}>{t.name}: {t.fix}</p>)}
      <p className="meta" style={{ margin: "8px 0 0" }}>Local heuristics based on the vendored li-human rules, not a real AI detector. Em dashes and curly quotes are the usual giveaways.</p>
    </div>
  );
}


function Setup({ ping, refresh, replay }: { ping: number; refresh: () => void; replay: () => void }) {
  const [h, setH] = useState<Health | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api<Health>("/api/status").then((x) => { setH(x); setErr(""); }).catch((e: Error) => setErr(e.message)); }, [ping]);
  const { t } = useTourState([ping]);
  const row = (ok: boolean, title: string, hint: string) => (
    <div className="check"><span className={`dot${ok ? " on" : ""}`} /><div>{title}<small>{hint}</small></div></div>
  );
  return (<>
    <h1>Setup</h1>
    <p className="lede">Everything the app needs to publish for real. Secrets live in environment variables (Vercel or your server&apos;s .env), never here.</p>
    {t && <section className="card" aria-label="Getting started" style={{ marginBottom: 16 }}>
      <div className="head"><h3 style={{ margin: 0 }}>Getting started</h3><button className="btn" onClick={replay}>Replay tour</button></div>
      <ol className="steps">{STEPS.map((s, i) => (
        <li key={s.key} className={t.steps[s.key] ? "done" : ""}>
          <span className="n">{t.steps[s.key] ? "✓" : i + 1}</span>
          <div>{s.title}<small>{s.body}</small></div>
          <span className={`badge ${t.steps[s.key] ? "published" : "draft"}`}>{t.steps[s.key] ? "Done" : "To do"}</span>
        </li>))}
      </ol>
    </section>}
    {err ? <p className="err" role="alert">Couldn&apos;t load status: {err}</p> : !h ? <p className="lede">Checking…</p> : <div className="card">
      {row(h.password, "Access password", "APP_PASSWORD protects this UI. Required in production.")}
      {row(h.cron, "Cron secret", "CRON_SECRET authorizes the scheduled publisher.")}
      {row(h.storage !== "missing", h.storage === "missing" ? "Storage not configured" : `Storage: ${h.storage === "postgres" ? "Postgres" : "SQLite"}`, h.storage === "missing" ? "Set DATABASE_URL to a Postgres database in Vercel." : h.storage === "postgres" ? "Posts and settings are saved in the database at DATABASE_URL." : "Posts and settings are saved in draftroom.db in the data folder.")}
      {row(h.linkedin.ok, h.linkedin.ok ? `LinkedIn: ${h.linkedin.name}` : "LinkedIn not connected", h.linkedin.error ?? "Token valid. LinkedIn tokens last about 60 days.")}
      {row(h.claude, h.ai ? `AI drafting: ${ENGINE[h.ai] ?? h.ai}` : "AI drafting", "Drafting, carousels, pamphlets and the voice profile. Pick the engine below.")}
      {row(h.media, "Image + video generation", "REPLICATE_API_TOKEN enables the Studio image and video tabs.")}
    </div>}
    <div style={{ marginTop: 16 }}><AiEngine onChange={refresh} /></div>
  </>);
}
