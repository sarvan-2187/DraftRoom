"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { api, CanvaButton, useMedia } from "./shared";
import CarouselEditor, { SlideCanvas } from "./CarouselEditor";
import { type Deck, TEMPLATES, buildDeck, renumber, restyle } from "./carousel-model";

type Tab = "repurpose" | "carousel" | "image" | "pamphlet" | "video";
interface Slide { title: string; body: string }
interface Pamphlet { title: string; tagline: string; panels: { heading: string; body: string; bullets?: string[] }[]; cta: string; imagePrompt: string }

export default function Studio({ say, onCompose }: { say: (m: string) => void; onCompose: (t: string) => void }) {
  const [tab, setTab] = useState<Tab>("carousel");
  const [seed, setSeed] = useState<{ slides: Slide[]; caption: string; n: number } | null>(null);
  return (<>
    <h1>Studio</h1>
    <p className="lede">Carousels, images, pamphlets and video. Generate here, or open in Canva to finish by hand.</p>
    <div className="chips" role="tablist">
      {(["carousel", "repurpose", "image", "pamphlet", "video"] as Tab[]).map((t) => (
        <button key={t} role="tab" className="chip" aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>
      ))}
    </div>
    {tab === "repurpose" && <Repurpose say={say} onCompose={onCompose} toCarousel={(slides, caption) => { setSeed({ slides, caption, n: (seed?.n ?? 0) + 1 }); setTab("carousel"); }} />}
    {tab === "carousel" && <Carousel key={seed?.n ?? 0} seed={seed} say={say} onCompose={onCompose} />}
    {tab === "image" && <ImageGen say={say} />}
    {tab === "pamphlet" && <PamphletGen say={say} />}
    {tab === "video" && <VideoGen say={say} />}
  </>);
}

type DesktopBridge = { savePdf: (name: string) => Promise<string | null> };

/**
 * Print only `children` (rendered into a portal), at a given @page size, then clean up.
 * In the desktop app this saves a PDF straight to disk instead of opening the print dialog.
 */
function usePrint(pageCss: string, fileName = "draftroom.pdf") {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    if (!printing) return;
    const style = document.createElement("style");
    style.textContent = `@page { ${pageCss} margin: 0; }`;
    document.head.appendChild(style);
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    const desktop = (window as unknown as { draftroom?: DesktopBridge }).draftroom;
    const t = setTimeout(() => {
      if (desktop) desktop.savePdf(fileName).catch(() => null).finally(done);
      else window.print();
    }, 250);
    return () => { clearTimeout(t); style.remove(); window.removeEventListener("afterprint", done); };
  }, [printing, pageCss, fileName]);
  return { printing, print: () => setPrinting(true) };
}

const SAVE_KEY = "draftroom.carousel.v2";
interface Saved { deck: Deck; caption: string; brief: string; savedAt?: string }
function loadSaved(): Saved | null {
  try { const v = localStorage.getItem(SAVE_KEY); return v ? (JSON.parse(v) as Saved) : null; } catch { return null; }
}

// Pictures are uploaded once as files (named by their hash) and the deck keeps only their URLs.
const uploaded = new Map<string, string>();
async function upload(src: string): Promise<string> {
  if (!src.startsWith("data:")) return src;
  const hit = uploaded.get(src); if (hit) return hit;
  const blob = await (await fetch(src)).blob();
  const res = await fetch("/api/studio/asset", { method: "POST", body: blob, headers: { "content-type": blob.type } });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error ?? `Upload failed (${res.status})`);
  uploaded.set(src, j.url); return j.url;
}
async function externalize(d: Deck): Promise<Deck> {
  return {
    ...d, slides: await Promise.all(d.slides.map(async (sl) => ({
      ...sl,
      bg: sl.bg.image ? { ...sl.bg, image: await upload(sl.bg.image) } : sl.bg,
      els: await Promise.all(sl.els.map(async (e) => (e.src ? { ...e, src: await upload(e.src) } : e))),
    }))),
  };
}
const sigOf = (deck: Deck | null, caption: string, brief: string) => JSON.stringify({ deck, caption, brief });
type Sync = "idle" | "saving" | "saved" | "local";

function Carousel({ seed, say, onCompose }: { seed: { slides: Slide[]; caption: string } | null; say: (m: string) => void; onCompose: (t: string) => void }) {
  const [saved] = useState(() => (seed ? null : loadSaved()));
  const [brief, setBrief] = useState(saved?.brief ?? ""); const [count, setCount] = useState(8);
  const [tpl, setTpl] = useState(saved?.deck.template ?? "ink");
  const [caption, setCaption] = useState(seed?.caption ?? saved?.caption ?? "");
  const [deck, setDeckState] = useState<Deck | null>(seed ? buildDeck(tpl, seed.slides, "") : saved?.deck ?? null);
  const [busy, setBusy] = useState(false);
  const { printing, print } = usePrint("size: 1080px 1350px;", "carousel.pdf");

  // Undo history: `base` is the last committed deck; drags and sliders update live without committing.
  const hist = useRef<{ past: Deck[]; future: Deck[]; base: Deck | null }>({ past: [], future: [], base: deck });
  const setDeck = useCallback((d: Deck, commit = true) => {
    const h = hist.current;
    if (commit && h.base && h.base !== d) { h.past = [...h.past.slice(-59), h.base]; h.future = []; }
    if (commit) h.base = d;
    setDeckState(d);
  }, []);
  const undo = useCallback(() => { const h = hist.current; const p = h.past.pop(); if (!p) return; if (h.base) h.future.push(h.base); h.base = p; setDeckState(p); }, []);
  const redo = useCallback(() => { const h = hist.current; const f = h.future.pop(); if (!f) return; if (h.base) h.past.push(h.base); h.base = f; setDeckState(f); }, []);

  // Autosave to the data folder (data/carousel.json plus picture files), with this browser as a fast cache.
  // The server copy is what follows you to another browser or the desktop app.
  const [sync, setSync] = useState<Sync>("idle");
  const [syncErr, setSyncErr] = useState("");
  const lastSig = useRef(sigOf(deck, caption, brief));
  const remote = useRef(false);
  const touched = useRef(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef<{ deck: Deck; caption: string; brief: string; sig: string } | null>(null);

  const save = useCallback(async (d: Deck, cap: string, br: string, sig: string) => {
    setSync("saving");
    try {
      const small = await externalize(d);
      const res = await fetch("/api/studio/deck", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ deck: small, caption: cap, brief: br }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error ?? `Save failed (${res.status})`);
      try { localStorage.setItem(SAVE_KEY, JSON.stringify({ deck: small, caption: cap, brief: br, savedAt: j.updatedAt })); } catch { /* cache only */ }
      lastSig.current = sig; if (pending.current?.sig === sig) pending.current = null;
      setSync("saved"); setSyncErr("");
    } catch (e) {
      // Keep the work in this browser and say so; the next edit tries the server again.
      try { localStorage.setItem(SAVE_KEY, JSON.stringify({ deck: d, caption: cap, brief: br, savedAt: new Date().toISOString() })); } catch { /* too big */ }
      setSync("local"); setSyncErr((e as Error).message);
    }
  }, []);

  // Open the server copy unless this browser holds newer work that never reached it.
  useEffect(() => {
    if (seed) return;
    let gone = false;
    fetch("/api/studio/deck").then((r) => (r.ok ? r.json() : null)).then((s: (Saved & { updatedAt?: string; remote?: boolean }) | null) => {
      if (gone || !s) return;
      remote.current = !!s.remote;
      if (touched.current) return;
      const localNewer = !!deck && (!s.deck || (!!saved?.savedAt && (!s.updatedAt || saved.savedAt > s.updatedAt)));
      if (localNewer) {
        // Work from before this feature, or from a session that couldn't reach the server: send it up now.
        const sig = lastSig.current; lastSig.current = "";
        queue.current = queue.current.then(() => save(deck!, caption, brief, sig));
        return;
      }
      if (!s.deck) return;
      if (sigOf(s.deck, s.caption, s.brief) === lastSig.current) return;
      lastSig.current = sigOf(s.deck, s.caption, s.brief);
      hist.current = { past: [], future: [], base: s.deck };
      setDeckState(s.deck); setCaption(s.caption); setBrief(s.brief); setTpl(s.deck.template); setSync("saved");
    }).catch(() => { /* offline: keep the browser copy */ });
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!deck) return;
    const sig = sigOf(deck, caption, brief);
    if (sig === lastSig.current) return;
    touched.current = true;
    pending.current = { deck, caption, brief, sig };
    // On GitHub storage every save is a commit, so wait for a longer pause in typing.
    const t = setTimeout(() => { queue.current = queue.current.then(() => save(deck, caption, brief, sig)); }, remote.current ? 6000 : 1200);
    return () => clearTimeout(t);
  }, [deck, caption, brief, save]);

  // Leaving the page with an edit still waiting: send it if its pictures are already uploaded.
  useEffect(() => {
    const flush = () => {
      const p = pending.current; if (!p) return;
      try { localStorage.setItem(SAVE_KEY, JSON.stringify({ deck: p.deck, caption: p.caption, brief: p.brief, savedAt: new Date().toISOString() })); } catch { /* too big */ }
      const body = JSON.stringify({ deck: p.deck, caption: p.caption, brief: p.brief });
      if (body.length < 60_000 && !body.includes("\"data:image/")) fetch("/api/studio/deck", { method: "PUT", headers: { "content-type": "application/json" }, body, keepalive: true }).catch(() => {});
    };
    window.addEventListener("pagehide", flush);
    return () => window.removeEventListener("pagehide", flush);
  }, []);

  async function generate() {
    setBusy(true);
    try {
      const r = await api<{ slides: Slide[]; caption: string }>("/api/studio/copy", { method: "POST", body: JSON.stringify({ type: "carousel", brief, slides: count }) });
      setDeck(buildDeck(tpl, r.slides, deck?.handle ?? "")); setCaption(r.caption ?? "");
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  }
  const blank = () => setDeck(buildDeck(tpl, [
    { title: "Your hook goes here", body: "One line that makes them swipe." },
    { title: "First point", body: "Say one thing per slide." },
    { title: "Second point", body: "Concrete beats clever." },
    { title: "What to do next", body: "Follow for more, or tell me in the comments." },
  ], deck?.handle ?? ""));

  return (<>
    <div className="studio-grid">
      <div>
        <div className="field"><label htmlFor="cb">What is the carousel about?</label>
          <textarea id="cb" style={{ minHeight: 120 }} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="Topic, audience, the 3-6 points you want to make, any real numbers or stories." /></div>
        <div className="row" style={{ marginBottom: 14 }}>
          <div className="field" style={{ margin: 0 }}><label htmlFor="cn">Slides</label>
            <input id="cn" type="number" min={5} max={12} className="input" style={{ width: 80 }} value={count} onChange={(e) => setCount(+e.target.value)} /></div>
          <div className="field" style={{ margin: 0 }}><label htmlFor="ct">Template</label>
            <select id="ct" className="input" value={deck?.template ?? tpl} onChange={(e) => { setTpl(e.target.value); if (deck) setDeck(restyle(deck, e.target.value)); }}>
              {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></div>
          <div className="field" style={{ margin: 0, flex: 1 }}><label htmlFor="ch">Name / handle on slides</label>
            <input id="ch" className="input" value={deck?.handle ?? ""} disabled={!deck} onChange={(e) => deck && setDeck(renumber({ ...deck, handle: e.target.value }), false)} onBlur={() => deck && setDeck(deck)} placeholder="@yourname" /></div>
        </div>
        <div className="row">
          <button className="btn primary" disabled={busy || !brief.trim()} onClick={generate}>{busy ? "Writing slides…" : deck ? "Rewrite slides" : "Generate carousel"}</button>
          {!deck && <button className="btn" onClick={blank}>Start blank</button>}
          <CanvaButton say={say} query="linkedin carousel" prompt={`LinkedIn carousel, 1080x1350, ${count} slides. ${brief}`} />
        </div>
      </div>
      <div className="card"><b>How it ships.</b><p className="lede" style={{ margin: "6px 0 0" }}>Download the PDF and upload it as a LinkedIn <i>document</i> post. The cron and API don&apos;t publish documents, so attach it when you post manually or from Claude Code.</p></div>
    </div>

    {deck && (<div onKeyDown={(e) => {
      const tg = e.target as HTMLElement;
      if (tg.closest("input, textarea, select, [contenteditable]")) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); }
    }}>
      <div className="row" style={{ margin: "24px 0 12px" }}>
        <button className="btn primary" onClick={print}>Download PDF</button>
        <button className="btn" onClick={undo} disabled={!hist.current.past.length}>Undo</button>
        <button className="btn" onClick={redo} disabled={!hist.current.future.length}>Redo</button>
        <button className="btn" onClick={() => { navigator.clipboard?.writeText(caption); say("Caption copied"); }}>Copy caption</button>
        <button className="btn" onClick={() => onCompose(caption)}>Use caption as a post</button>
        <button className="btn danger" onClick={() => {
          if (!confirm("Clear this carousel? This can't be undone.")) return;
          setDeck(null as unknown as Deck); pending.current = null; lastSig.current = sigOf(null, caption, brief); setSync("idle");
          try { localStorage.removeItem(SAVE_KEY); } catch { /* private mode */ }
          queue.current = queue.current.then(() => fetch("/api/studio/deck", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ deck: null, caption: "", brief }) }).then(() => undefined, () => undefined));
        }}>Clear</button>
        <span className="cv-sync" role="status" title={syncErr || undefined}>
          {sync === "saving" ? "Saving…" : sync === "saved" ? "Saved" : sync === "local" ? "Saved in this browser only" : ""}
        </span>
      </div>
      <CarouselEditor deck={deck} setDeck={setDeck} say={say} />
      <div className="field" style={{ marginTop: 20 }}><label htmlFor="cap">Post caption</label><textarea id="cap" style={{ minHeight: 90 }} value={caption} onChange={(e) => setCaption(e.target.value)} /></div>
    </div>)}
    {printing && deck && createPortal(<div className="print-root">{deck.slides.map((s) => <div key={s.id} className="cv-print"><SlideCanvas s={s} /></div>)}</div>, document.body)}
  </>);
}

function MediaResult({ kind, m }: { kind: "image" | "video"; m: ReturnType<typeof useMedia> }) {
  if (m.status === "idle") return null;
  if (m.busy) return <div className="card" role="status" style={{ marginTop: 16 }}>{m.status === "starting" ? "Starting…" : kind === "video" ? "Rendering video. This usually takes 1-5 minutes; you can stay on this tab." : "Generating…"}</div>;
  if (m.status === "failed") return <div className="err" style={{ marginTop: 16 }}>{m.error}</div>;
  return (
    <div style={{ marginTop: 16 }}>
      {kind === "image"
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={m.output} alt="Generated" style={{ maxWidth: "100%", maxHeight: 520, borderRadius: 8, border: "1px solid var(--line)" }} />
        : <video src={m.output} controls style={{ maxWidth: "100%", maxHeight: 520, borderRadius: 8 }} />}
      <div className="row" style={{ marginTop: 10 }}>
        <a className="btn" href={m.output} target="_blank" rel="noreferrer" download>Open / download</a>
        <span className="meta">Provider links expire after about an hour. Download it now.</span>
      </div>
    </div>
  );
}

function ImageGen({ say }: { say: (m: string) => void }) {
  const [prompt, setPrompt] = useState(""); const [aspect, setAspect] = useState("4:5");
  const m = useMedia("image");
  return (<>
    <div className="field"><label htmlFor="ip">Describe the image</label>
      <textarea id="ip" style={{ minHeight: 110 }} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="A clean desk at golden hour, laptop open, shallow depth of field, editorial photo style. No text." /></div>
    <div className="row">
      <select aria-label="Aspect ratio" className="input" style={{ width: 200 }} value={aspect} onChange={(e) => setAspect(e.target.value)}>
        <option value="4:5">4:5 portrait (feed)</option><option value="1:1">1:1 square</option><option value="16:9">16:9 landscape</option><option value="9:16">9:16 story</option></select>
      <button className="btn primary" disabled={m.busy || !prompt.trim()} onClick={() => m.run(prompt, aspect)}>Generate image</button>
      <CanvaButton say={say} query="linkedin post" prompt={prompt} />
    </div>
    <p className="lede" style={{ marginTop: 10 }}>Image models draw text badly. Generate the picture, then add words in Canva.</p>
    <MediaResult kind="image" m={m} />
  </>);
}

function PamphletView({ p, img, landscape }: { p: Pamphlet; img?: string; landscape: boolean }) {
  return (
    <div className={`pamph ${landscape ? "land" : "port"}`}>
      <header style={img ? { backgroundImage: `linear-gradient(#0008,#000a), url(${img})` } : undefined}>
        <h2>{p.title}</h2><p>{p.tagline}</p>
      </header>
      <div className="panels">{p.panels.map((x, i) => (
        <section key={i}><h3>{x.heading}</h3><p>{x.body}</p>{x.bullets?.length ? <ul>{x.bullets.map((b, j) => <li key={j}>{b}</li>)}</ul> : null}</section>))}
      </div>
      <footer>{p.cta}</footer>
    </div>
  );
}

function PamphletGen({ say }: { say: (m: string) => void }) {
  const [kind, setKind] = useState("Event"); const [layout, setLayout] = useState("tri-fold"); const [brief, setBrief] = useState("");
  const [p, setP] = useState<Pamphlet | null>(null); const [busy, setBusy] = useState(false);
  const img = useMedia("image");
  const landscape = layout === "tri-fold";
  const { printing, print } = usePrint(landscape ? "size: A4 landscape;" : "size: A4 portrait;", "pamphlet.pdf");

  async function generate() {
    setBusy(true);
    try { setP(await api<Pamphlet>("/api/studio/copy", { method: "POST", body: JSON.stringify({ type: "pamphlet", kind, layout, brief }) })); }
    catch (e) { say((e as Error).message); }
    setBusy(false);
  }
  return (<>
    <div className="row" style={{ marginBottom: 14 }}>
      <div className="field" style={{ margin: 0 }}><label htmlFor="pk">Type</label>
        <select id="pk" className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
          {["Event", "Product", "Service", "Course / workshop", "Personal brand", "Hiring"].map((k) => <option key={k}>{k}</option>)}</select></div>
      <div className="field" style={{ margin: 0 }}><label htmlFor="pl">Layout</label>
        <select id="pl" className="input" value={layout} onChange={(e) => setLayout(e.target.value)}><option value="tri-fold">Tri-fold (A4 landscape)</option><option value="single">Single sheet (A4)</option></select></div>
    </div>
    <div className="field"><label htmlFor="pb">Brief</label>
      <textarea id="pb" style={{ minHeight: 110 }} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="What it is, who it is for, the key facts (date, place, price, contact). Anything missing is marked [add: …]." /></div>
    <div className="row">
      <button className="btn primary" disabled={busy || !brief.trim()} onClick={generate}>{busy ? "Writing…" : "Generate pamphlet"}</button>
      <CanvaButton say={say} query={`${kind} ${landscape ? "tri-fold brochure" : "flyer"}`} prompt={`${kind} ${layout} pamphlet. ${brief}`} />
    </div>
    {p && (<>
      <div className="row" style={{ margin: "20px 0 12px" }}>
        <button className="btn primary" onClick={print}>Download PDF</button>
        <button className="btn" disabled={img.busy} onClick={() => img.run(p.imagePrompt, landscape ? "16:9" : "4:5")}>{img.busy ? "Generating cover…" : "Generate cover image"}</button>
        {img.status === "failed" && <span className="err">{img.error}</span>}
      </div>
      <div className="pamph-wrap"><PamphletView p={p} img={img.output} landscape={landscape} /></div>
      <p className="lede" style={{ marginTop: 10 }}>A first-draft layout, not print-ready artwork: refine it in Canva for bleed, folds and brand fonts.</p>
    </>)}
    {printing && p && createPortal(<div className="print-root"><PamphletView p={p} img={img.output} landscape={landscape} /></div>, document.body)}
  </>);
}

function VideoGen({ say }: { say: (m: string) => void }) {
  const [prompt, setPrompt] = useState(""); const m = useMedia("video");
  return (<>
    <div className="field"><label htmlFor="vp">Describe the video</label>
      <textarea id="vp" style={{ minHeight: 120 }} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="A 5-second slow push-in on a founder at a whiteboard, natural light, handheld, cinematic. No on-screen text." /></div>
    <div className="row">
      <button className="btn primary" disabled={m.busy || !prompt.trim()} onClick={() => { if (confirm("Video generation is billed per run by your provider. Start?")) m.run(prompt); }}>Generate video</button>
      <CanvaButton say={say} query="linkedin video" prompt={prompt} />
    </div>
    <p className="lede" style={{ marginTop: 10 }}>Clips are a few seconds long. Use Canva to add captions, music and your logo, and to stitch clips together.</p>
    <MediaResult kind="video" m={m} />
  </>);
}

function Repurpose({ say, onCompose, toCarousel }: { say: (m: string) => void; onCompose: (t: string) => void; toCarousel: (s: Slide[], c: string) => void }) {
  const [url, setUrl] = useState(""); const [text, setText] = useState("");
  const [out, setOut] = useState<{ post: string; slides: Slide[]; caption: string } | null>(null); const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try { setOut(await api("/api/ai/repurpose", { method: "POST", body: JSON.stringify({ url: text.trim() ? "" : url, text }) })); }
    catch (e) { say((e as Error).message); }
    setBusy(false);
  }
  return (<>
    <div className="field"><label htmlFor="ru">Link to an article or page</label><input id="ru" className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" /></div>
    <div className="field"><label htmlFor="rt">…or paste text (a transcript, a PDF&apos;s text, your own notes)</label><textarea id="rt" style={{ minHeight: 140 }} value={text} onChange={(e) => setText(e.target.value)} /></div>
    <button className="btn primary" disabled={busy || (!url.trim() && !text.trim())} onClick={go}>{busy ? "Repurposing…" : "Turn it into a post + carousel"}</button>
    <p className="lede" style={{ marginTop: 10 }}>Links must be public https pages. YouTube and PDFs: paste the transcript or text. Only repurpose content you have the right to use, and say where an idea came from when it isn&apos;t yours.</p>
    {out && (<div className="studio-grid" style={{ marginTop: 16 }}>
      <div className="field"><label htmlFor="ro">Post</label><textarea id="ro" value={out.post} onChange={(e) => setOut({ ...out, post: e.target.value })} />
        <div className="row"><button className="btn primary" onClick={() => onCompose(out.post)}>Use as a post</button>
          <button className="btn" onClick={() => toCarousel(out.slides, out.caption)}>Open as carousel ({out.slides.length} slides)</button></div></div>
    </div>)}
  </>);
}
