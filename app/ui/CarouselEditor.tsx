"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type Deck, type El, type Font, type SlideDoc, FONT, H, M, TEMPLATES, W, buildSlide, renumber, restyle, rid, tplById } from "./carousel-model";
import { type GCat, GCATS, GRAPHICS, GraphicSvg, gById } from "./carousel-graphics";

/** One slide, drawn at 1080x1350. The editor, thumbnails and the PDF all use this. */
export function SlideCanvas({ s, sel, editing, onDown, onEdit, onText }: {
  s: SlideDoc; sel?: string | null; editing?: string | null;
  onDown?: (e: React.PointerEvent, el: El, mode: "move" | "resize") => void;
  onEdit?: (id: string) => void; onText?: (id: string, t: string) => void;
}) {
  return (
    <div className="cv-slide" style={{ background: s.bg.color }}>
      {s.bg.image && <div className="cv-bg" style={{ backgroundImage: `url("${s.bg.image}")` }} />}
      {s.bg.image && !!s.bg.overlay && <div className="cv-bg" style={{ background: `rgba(10,6,14,${s.bg.overlay})` }} />}
      {s.els.map((el) => {
        const style: React.CSSProperties = {
          left: el.x, top: el.y, width: el.w || undefined, opacity: el.opacity ?? 1,
          transform: el.rot ? `rotate(${el.rot}deg)` : undefined,
          ...(el.kind === "text" ? {
            fontFamily: FONT[el.font ?? "sans"], fontSize: el.size, fontWeight: el.weight, color: el.color, textAlign: el.align,
            lineHeight: el.lh, textTransform: el.caps ? "uppercase" : undefined, fontStyle: el.italic ? "italic" : undefined,
          } : { height: el.h, background: el.kind === "shape" ? el.fill : undefined, borderRadius: el.radius, border: el.border }),
        };
        const interactive = !!onDown;
        const isEditing = editing === el.id;
        return (
          <div key={el.id} data-id={el.id} className={`cv-el cv-${el.kind}${sel === el.id ? " on" : ""}${interactive ? " live" : ""}`} style={style}
            tabIndex={interactive ? 0 : undefined} role={interactive ? "button" : undefined}
            aria-label={interactive ? (el.kind === "text" ? `Text: ${(el.text ?? "").slice(0, 40)}` : el.kind === "graphic" ? gById(el.g)?.name ?? "Graphic" : el.kind) : undefined}
            onPointerDown={interactive && !isEditing ? (e) => onDown!(e, el, "move") : undefined}
            onDoubleClick={interactive && el.kind === "text" ? () => onEdit?.(el.id) : undefined}>
            {el.kind === "text" && (isEditing
              ? <EditableText value={el.text ?? ""} onDone={(t) => onText?.(el.id, t)} />
              : (el.text || (interactive ? <span className="cv-ph">Double-click to type</span> : null)))}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {el.kind === "image" && el.src && <img src={el.src} alt="" draggable={false} style={{ borderRadius: el.radius, transform: el.flip ? "scaleX(-1)" : undefined }} />}
            {el.kind === "graphic" && el.g && <GraphicSvg g={el.g} w={el.w} h={el.h} a={el.fill ?? "#000"} b={el.fill2 ?? "#0003"} sw={el.sw} v={el.v} flip={el.flip} />}
            {interactive && sel === el.id && !isEditing && <span className="cv-handle" onPointerDown={(e) => { e.stopPropagation(); onDown!(e, el, "resize"); }} />}
          </div>
        );
      })}
    </div>
  );
}

function EditableText({ value, onDone }: { value: string; onDone: (t: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const finish = useRef(onDone); finish.current = onDone;
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    el.textContent = value; el.focus();
    const r = document.createRange(); r.selectNodeContents(el);
    const sel = window.getSelection(); sel?.removeAllRanges(); sel?.addRange(r);
    // Clicking another layer unmounts this before blur fires; save what was typed anyway.
    return () => { if (!done.current) finish.current(el.innerText.replace(/\n$/, "")); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={ref} className="cv-edit" contentEditable="plaintext-only" suppressContentEditableWarning
    onBlur={(e) => { done.current = true; onDone(e.currentTarget.innerText.replace(/\n$/, "")); }}
    onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") (e.target as HTMLElement).blur(); }}
    onPointerDown={(e) => e.stopPropagation()} />;
}

/** Downscale an uploaded picture so a deck stays small enough to autosave. */
async function toDataUrl(file: File, max = 1600): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL(file.type === "image/png" ? "image/png" : "image/jpeg", 0.86);
}

function pickImage(): Promise<File | null> {
  return new Promise((res) => {
    const i = document.createElement("input"); i.type = "file"; i.accept = "image/*";
    i.onchange = () => res(i.files?.[0] ?? null); i.click();
  });
}

const SNAP = 12;
type Drag = { id: string; mode: "move" | "resize"; sx: number; sy: number; ox: number; oy: number; ow: number; oh: number; moved: boolean; xs: number[]; ys: number[] };

/** Lines a moving layer can snap to: the page centre and margins, plus every other layer's edges and centre. */
function snapTargets(stage: HTMLElement | null, skip: string) {
  const xs = [W / 2, M, W - M], ys = [H / 2, M, H - M];
  stage?.querySelectorAll<HTMLElement>(".cv-el[data-id]").forEach((n) => {
    if (n.dataset.id === skip) return;
    const x = n.offsetLeft, y = n.offsetTop, w = n.offsetWidth, h = n.offsetHeight;
    if (w >= W - 1 && h >= H - 1) return; // full-page backgrounds would snap everything
    xs.push(x, x + w / 2, x + w); ys.push(y, y + h / 2, y + h);
  });
  return { xs, ys };
}

/** Best snap for a box edge set (start, centre, end): the shift to apply and the guide line, if any is within reach. */
function snap1(pos: number, size: number, lines: number[]): { d: number; at?: number } {
  let best = { d: 0, at: undefined as number | undefined, dist: SNAP };
  for (const edge of [pos, pos + size / 2, pos + size]) for (const l of lines) {
    const dist = Math.abs(l - edge);
    if (dist < best.dist) best = { d: l - edge, at: l, dist };
  }
  return { d: best.d, at: best.at };
}

export default function CarouselEditor({ deck, setDeck, say }: { deck: Deck; setDeck: (d: Deck, commit?: boolean) => void; say: (m: string) => void }) {
  const [cur, setCur] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [guides, setGuides] = useState<{ v?: number; h?: number }>({});
  const [scale, setScale] = useState(0.4);
  const [lib, setLib] = useState(false);
  const [cat, setCat] = useState<GCat>("Arrows");
  const stage = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const live = useRef(deck); live.current = deck;

  const idx = Math.min(cur, deck.slides.length - 1);
  const root = useRef<HTMLDivElement>(null);
  // Keep keyboard focus on the selected layer, so Delete and the arrows act on it right after adding it.
  useEffect(() => {
    if (!sel || editing) return;
    const n = root.current?.querySelector<HTMLElement>(".cv-stage .cv-el.on");
    if (n && !n.contains(document.activeElement)) n.focus({ preventScroll: true });
  }, [sel, editing, idx]);
  const slide = deck.slides[idx];
  const el = slide?.els.find((e) => e.id === sel) ?? null;

  useLayoutEffect(() => {
    const s = stage.current; if (!s) return;
    const ro = new ResizeObserver(() => setScale(Math.max(0.1, Math.min((s.clientWidth - 32) / W, 760 / H))));
    ro.observe(s); return () => ro.disconnect();
  }, []);

  const patchSlide = useCallback((f: (s: SlideDoc) => SlideDoc, commit = true) => {
    const d = live.current;
    setDeck({ ...d, slides: d.slides.map((s, i) => (i === idx ? f(s) : s)) }, commit);
  }, [idx, setDeck]);
  const patchEl = useCallback((id: string, p: Partial<El>, commit = true) =>
    patchSlide((s) => ({ ...s, els: s.els.map((e) => (e.id === id ? { ...e, ...p } : e)) }), commit), [patchSlide]);

  // ---- pointer drag / resize with centre and margin snapping
  const onDown = (e: React.PointerEvent, target: El, mode: "move" | "resize") => {
    if (e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).focus({ preventScroll: true });
    setSel(target.id); setEditing(null);
    const h = target.kind === "text" ? ((e.currentTarget.closest(".cv-el") as HTMLElement)?.offsetHeight ?? 0) : target.h;
    const node = (e.currentTarget as HTMLElement).closest(".cv-el") as HTMLElement | null;
    drag.current = { id: target.id, mode, sx: e.clientX, sy: e.clientY, ox: target.x, oy: target.y, ow: node?.offsetWidth || target.w || 400, oh: h, moved: false, ...snapTargets(stage.current, target.id) };
  };
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const d = drag.current; if (!d) return;
      const dx = (e.clientX - d.sx) / scale, dy = (e.clientY - d.sy) / scale;
      if (!d.moved && Math.abs(dx) + Math.abs(dy) < 3) return;
      d.moved = true;
      if (d.mode === "resize") {
        const w = Math.max(40, Math.round(d.ow + dx));
        const p: Partial<El> = { w };
        const t = live.current.slides[idx]?.els.find((x) => x.id === d.id);
        if (t && t.kind !== "text") p.h = Math.max(10, Math.round(e.shiftKey ? d.oh * (w / d.ow) : d.oh + dy));
        patchEl(d.id, p, false); return;
      }
      let x = Math.round(d.ox + dx), y = Math.round(d.oy + dy);
      const g: { v?: number; h?: number } = {};
      // Hold Alt to place freely.
      if (!e.altKey) {
        const sx = snap1(x, d.ow, d.xs), sy = snap1(y, d.oh, d.ys);
        x = Math.round(x + sx.d); y = Math.round(y + sy.d); g.v = sx.at; g.h = sy.at;
      }
      setGuides(g);
      patchEl(d.id, { x, y }, false);
    };
    const up = () => {
      const d = drag.current; drag.current = null; setGuides({});
      if (d?.moved) setDeck(live.current, true);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [scale, idx, patchEl, setDeck]);

  // ---- keyboard: nudge, delete, duplicate (undo/redo live in the parent)
  const onKey = (e: React.KeyboardEvent) => {
    if (editing || !el) return;
    // Only keys pressed on the canvas move or delete layers; buttons and fields in the panel behave normally.
    if (!(e.target as HTMLElement).closest(".cv-stage")) return;
    const step = e.shiftKey ? 10 : 2;
    const mv: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (mv[e.key]) { e.preventDefault(); patchEl(el.id, { x: el.x + mv[e.key][0], y: el.y + mv[e.key][1] }); }
    else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(); }
    else if (e.key === "Enter" && el.kind === "text") { e.preventDefault(); setEditing(el.id); }
    else if (e.key === "Escape") setSel(null);
    else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "d") { e.preventDefault(); dup(); }
  };

  const remove = () => { if (!el) return; patchSlide((s) => ({ ...s, els: s.els.filter((x) => x.id !== el.id) })); setSel(null); };
  const dup = () => { if (!el) return; const c = { ...el, id: rid(), x: el.x + 30, y: el.y + 30, role: "free" as const }; patchSlide((s) => ({ ...s, els: [...s.els, c] })); setSel(c.id); };
  const layer = (dir: 1 | -1) => el && patchSlide((s) => {
    const a = [...s.els]; const i = a.findIndex((x) => x.id === el.id); const j = i + dir;
    if (j < 0 || j >= a.length) return s; [a[i], a[j]] = [a[j], a[i]]; return { ...s, els: a };
  });
  const add = async (kind: El["kind"]) => {
    let n: El;
    if (kind === "text") n = { id: rid(), kind, role: "free", x: M, y: 600, w: W - 2 * M, h: 0, text: "New text", font: "sans", size: 56, weight: 600, color: slide.els.find((x) => x.role === "title")?.color ?? "#111", align: "left", lh: 1.15 };
    else if (kind === "shape") n = { id: rid(), kind, role: "free", x: 390, y: 575, w: 300, h: 200, fill: "#ff5c9d", radius: 24 };
    else {
      const f = await pickImage(); if (!f) return;
      try {
        const src = await toDataUrl(f, 1200); const img = new Image(); img.src = src; await img.decode();
        const w = 600, h = Math.round(600 * img.height / img.width);
        n = { id: rid(), kind, role: "free", x: (W - w) / 2, y: (H - h) / 2, w, h, src, radius: 16 };
      } catch (err) { say((err as Error).message); return; }
    }
    patchSlide((s) => ({ ...s, els: [...s.els, n] })); setSel(n.id);
  };
  const addGraphic = (id: string) => {
    const g = gById(id); if (!g) return;
    const t = tplById(deck.template);
    const a = t.swatch[2].toLowerCase() === slide.bg.color.toLowerCase() ? t.swatch[1] : t.swatch[2];
    const b = g.b === "on" ? slide.bg.color : g.b === "track" ? `${a}40` : t.swatch[1];
    const [w, h] = g.size;
    const n: El = { id: rid(), kind: "graphic", role: "free", g: id, x: Math.round((W - w) / 2), y: Math.round((H - h) / 2), w, h, fill: a, fill2: b, sw: g.sw, v: g.value ? 70 : undefined, opacity: g.opacity };
    patchSlide((s) => ({ ...s, els: [...s.els, n] })); setSel(n.id);
  };
  const setBgImage = async () => {
    const f = await pickImage(); if (!f) return;
    try { const src = await toDataUrl(f); patchSlide((s) => ({ ...s, bg: { ...s.bg, image: src, overlay: s.bg.overlay ?? 0.35 } })); }
    catch (err) { say((err as Error).message); }
  };
  const bgAll = () => { const bg = slide.bg; setDeck({ ...deck, slides: deck.slides.map((s) => ({ ...s, bg })) }); say("Background applied to every slide"); };

  // ---- slides
  const slidesOp = (f: (a: SlideDoc[]) => SlideDoc[], next: number) => { setDeck(renumber({ ...deck, slides: f([...deck.slides]) })); setCur(next); setSel(null); };
  const addSlide = () => slidesOp((a) => { a.splice(idx + 1, 0, buildSlide(deck.template, { title: "New point", body: "Say one thing here." }, Math.min(1, idx + 1), Math.max(3, a.length + 1), deck.handle)); return a; }, idx + 1);
  const dupSlide = () => slidesOp((a) => { a.splice(idx + 1, 0, { ...a[idx], id: rid(), els: a[idx].els.map((e) => ({ ...e, id: rid() })) }); return a; }, idx + 1);
  const delSlide = () => deck.slides.length > 1 && slidesOp((a) => { a.splice(idx, 1); return a; }, Math.max(0, idx - 1));
  const moveSlide = (dir: 1 | -1) => { const j = idx + dir; if (j < 0 || j >= deck.slides.length) return; slidesOp((a) => { [a[idx], a[j]] = [a[j], a[idx]]; return a; }, j); };

  if (!slide) return null;
  const t = tplById(deck.template);

  return (
    <div className="cv" ref={root} onKeyDown={onKey}>
      <div className="cv-tpls" role="radiogroup" aria-label="Template">
        {TEMPLATES.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={deck.template === x.id} className="cv-tpl" title={x.note}
            onClick={() => { setDeck(restyle(deck, x.id)); setSel(null); }}>
            <span className="sw" style={{ background: x.preview ? `${x.swatch[0]} url("${x.preview}") center / cover` : x.swatch[0] }}><i style={{ background: x.swatch[2] }} /><b style={{ background: x.swatch[1] }} /></span>
            {x.name}
          </button>))}
      </div>
      {t.image && !deck.slides.some((s) => s.bg.image) && <p className="lede" style={{ margin: "0 0 10px" }}>Photo needs a picture: select a slide and use <b>Background image</b>, then <b>Use on all slides</b>.</p>}

      <div className="cv-work">
        <ol className="cv-rail" aria-label="Slides">
          {deck.slides.map((s, i) => (
            <li key={s.id}>
              <button type="button" className="cv-thumb" aria-current={i === idx ? "true" : undefined} aria-label={`Slide ${i + 1}`} onClick={() => { setCur(i); setSel(null); }}>
                <span className="cv-mini"><span className="cv-scale" style={{ transform: `scale(${96 / W})` }}><SlideCanvas s={s} /></span></span>
                <small>{i + 1}</small>
              </button>
            </li>))}
          <li><button type="button" className="btn" style={{ width: "100%" }} onClick={addSlide}>Add slide</button></li>
        </ol>

        <div className="cv-center">
          <div className="row cv-bar">
            <button type="button" className="btn" onClick={() => add("text")}>Text</button>
            <button type="button" className="btn" onClick={() => add("shape")}>Shape</button>
            <button type="button" className="btn" onClick={() => add("image")}>Image</button>
            <button type="button" className={`btn${lib ? " on" : ""}`} aria-expanded={lib} aria-controls="cv-lib" onClick={() => setLib(!lib)}>Graphics</button>
            <span className="cv-sep" />
            <span className="cv-lbl">Slide</span>
            <button type="button" className="btn" onClick={() => moveSlide(-1)} disabled={idx === 0} aria-label="Move slide earlier">↑</button>
            <button type="button" className="btn" onClick={() => moveSlide(1)} disabled={idx === deck.slides.length - 1} aria-label="Move slide later">↓</button>
            <button type="button" className="btn" onClick={dupSlide} aria-label="Duplicate slide">Duplicate</button>
            <button type="button" className="btn danger" onClick={delSlide} disabled={deck.slides.length < 2} aria-label="Delete slide">Delete</button>
          </div>
          {lib && <div id="cv-lib" className="cv-lib">
            <div className="seg cv-cats" role="tablist" aria-label="Graphic type">
              {GCATS.map((c) => <button key={c} type="button" role="tab" aria-selected={cat === c} aria-pressed={cat === c} onClick={() => setCat(c)}>{c}</button>)}
            </div>
            <div className="cv-gfx">
              {GRAPHICS.filter((g) => g.cat === cat).map((g) => {
                const k = 64 / Math.max(g.size[0], g.size[1]);
                return <button key={g.id} type="button" className="cv-g" title={g.name} aria-label={`Add ${g.name}`} onClick={() => addGraphic(g.id)}>
                  <span style={{ width: g.size[0] * k, height: g.size[1] * k }}>
                    <span style={{ transform: `scale(${k})`, transformOrigin: "top left", display: "block", width: g.size[0], height: g.size[1], opacity: g.opacity }}>
                      <GraphicSvg g={g.id} w={g.size[0]} h={g.size[1]} a="var(--text)" b={g.b === "on" ? "var(--surface)" : "color-mix(in oklch, var(--text) 22%, transparent)"} />
                    </span>
                  </span>
                  <small>{g.name}</small>
                </button>;
              })}
            </div>
          </div>}
          <div ref={stage} className="cv-stage"
            onPointerDown={(e) => { if (e.target === e.currentTarget || (e.target as HTMLElement).classList.contains("cv-slide") || (e.target as HTMLElement).classList.contains("cv-bg")) { setSel(null); setEditing(null); } }}>
            <div className="cv-frame" style={{ width: W * scale, height: H * scale }}>
              {/* --inv keeps handles and outlines the same size on screen at any zoom. */}
              <div className="cv-scale" style={{ transform: `scale(${scale})`, ["--inv" as string]: 1 / scale }}>
                <SlideCanvas s={slide} sel={sel} editing={editing}
                  onDown={onDown} onEdit={(id) => { setSel(id); setEditing(id); }}
                  onText={(id, txt) => { setEditing(null); patchEl(id, { text: txt }); }} />
                {guides.v !== undefined && <div className="cv-guide v" style={{ left: guides.v }} />}
                {guides.h !== undefined && <div className="cv-guide h" style={{ top: guides.h }} />}
              </div>
            </div>
          </div>
          <p className="cv-tip">Drag to move (snaps to the page and other layers; hold Alt to place freely), corner to resize (Shift keeps the ratio). Double-click or Enter to edit text. Arrows nudge, Delete removes, Ctrl/⌘+D duplicates, Ctrl/⌘+Z undoes.</p>
        </div>

        <aside className="cv-panel" aria-label="Properties">
          {el ? <ElPanel el={el} set={(p, c) => patchEl(el.id, p, c)} remove={remove} dup={dup} layer={layer}
            replace={async () => { const f = await pickImage(); if (f) toDataUrl(f, 1200).then((src) => patchEl(el.id, { src }), (e: Error) => say(e.message)); }} />
            : <>
              <h3>Slide {idx + 1}</h3>
              <Row label="Background"><input type="color" aria-label="Background colour" value={slide.bg.color} onChange={(e) => patchSlide((s) => ({ ...s, bg: { ...s.bg, color: e.target.value } }), false)} onBlur={() => setDeck(live.current, true)} /></Row>
              <div className="row" style={{ margin: "8px 0" }}>
                <button type="button" className="btn" onClick={setBgImage}>Background image</button>
                {slide.bg.image && <button type="button" className="btn" onClick={() => patchSlide((s) => ({ ...s, bg: { color: s.bg.color } }))}>Remove image</button>}
              </div>
              {slide.bg.image && <Row label={`Darken ${Math.round((slide.bg.overlay ?? 0) * 100)}%`}>
                <input type="range" min={0} max={0.85} step={0.05} value={slide.bg.overlay ?? 0} onChange={(e) => patchSlide((s) => ({ ...s, bg: { ...s.bg, overlay: +e.target.value } }), false)} onPointerUp={() => setDeck(live.current, true)} /></Row>}
              <button type="button" className="btn" onClick={bgAll}>Use on all slides</button>
              <p className="lede" style={{ marginTop: 16 }}>Click anything on the slide to change it.</p>
            </>}
        </aside>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="cv-row"><span>{label}</span>{children}</label>;
}

function ElPanel({ el, set, remove, dup, layer, replace }: { el: El; set: (p: Partial<El>, commit?: boolean) => void; remove: () => void; dup: () => void; layer: (d: 1 | -1) => void; replace: () => void }) {
  const live = (p: Partial<El>) => set(p, false);
  const commit = () => set({}, true);
  return (<>
    <h3>{el.kind === "text" ? "Text" : el.kind === "shape" ? "Shape" : el.kind === "graphic" ? gById(el.g)?.name ?? "Graphic" : "Image"}</h3>
    {el.kind === "text" && <>
      <textarea aria-label="Text" rows={3} value={el.text ?? ""} onChange={(e) => live({ text: e.target.value })} onBlur={commit} style={{ minHeight: 70 }} />
      <Row label="Font"><select className="input" value={el.font} onChange={(e) => set({ font: e.target.value as Font })}>
        <option value="sans">Geist</option><option value="serif">Instrument Serif</option><option value="display">Anton (condensed)</option><option value="mono">Geist Mono</option></select></Row>
      <Row label={`Size ${el.size}`}><input type="range" min={18} max={240} value={el.size} onChange={(e) => live({ size: +e.target.value })} onPointerUp={commit} onKeyUp={commit} /></Row>
      <Row label="Weight"><select className="input" value={el.weight} onChange={(e) => set({ weight: +e.target.value })}>
        {[400, 500, 600, 700, 800].map((w) => <option key={w} value={w}>{w}</option>)}</select></Row>
      <Row label="Colour"><input type="color" value={(el.color ?? "#000000").slice(0, 7)} onChange={(e) => live({ color: e.target.value })} onBlur={commit} /></Row>
      <div className="seg" role="group" aria-label="Alignment" style={{ margin: "6px 0" }}>
        {(["left", "center", "right"] as const).map((a) => <button key={a} type="button" aria-pressed={el.align === a} onClick={() => set({ align: a })}>{a[0].toUpperCase() + a.slice(1)}</button>)}
      </div>
      <div className="seg" role="group" aria-label="Style" style={{ margin: "6px 0 6px 6px" }}>
        <button type="button" aria-pressed={!!el.caps} onClick={() => set({ caps: !el.caps })}>Caps</button>
        <button type="button" aria-pressed={!!el.italic} onClick={() => set({ italic: !el.italic })}>Italic</button>
      </div>
      <Row label={`Line height ${el.lh?.toFixed(2)}`}><input type="range" min={0.8} max={1.8} step={0.02} value={el.lh} onChange={(e) => live({ lh: +e.target.value })} onPointerUp={commit} onKeyUp={commit} /></Row>
    </>}
    {el.kind === "shape" && <>
      <Row label="Fill"><input type="color" value={(el.fill ?? "#000000").slice(0, 7)} onChange={(e) => live({ fill: e.target.value })} onBlur={commit} /></Row>
    </>}
    {el.kind === "graphic" && (() => { const g = gById(el.g); return <>
      <Row label="Colour"><input type="color" value={(el.fill ?? "#000000").slice(0, 7)} onChange={(e) => live({ fill: e.target.value })} onBlur={commit} /></Row>
      {g?.b && <Row label={g.b === "on" ? "Inner colour" : g.b === "track" ? "Track colour" : "Second colour"}>
        <input type="color" value={(el.fill2 ?? "#cccccc").slice(0, 7)} onChange={(e) => live({ fill2: g.b === "track" ? `${e.target.value}40` : e.target.value })} onBlur={commit} /></Row>}
      {g?.sw !== undefined && <Row label={`Stroke ${el.sw ?? g.sw}`}><input type="range" min={2} max={60} value={el.sw ?? g.sw} onChange={(e) => live({ sw: +e.target.value })} onPointerUp={commit} onKeyUp={commit} /></Row>}
      {g?.value && <Row label={`Amount ${el.v ?? 70}%`}><input type="range" min={0} max={100} value={el.v ?? 70} onChange={(e) => live({ v: +e.target.value })} onPointerUp={commit} onKeyUp={commit} /></Row>}
    </>; })()}
    {el.kind === "image" && <button type="button" className="btn" onClick={replace} style={{ marginBottom: 8 }}>Replace image</button>}
    {(el.kind === "image" || el.kind === "graphic") && <button type="button" className="btn" aria-pressed={!!el.flip} onClick={() => set({ flip: !el.flip })} style={{ marginBottom: 8, marginLeft: el.kind === "image" ? 6 : 0 }}>Flip</button>}
    <Row label={`Rotate ${el.rot ?? 0}°`}><input type="range" min={-180} max={180} value={el.rot ?? 0} onChange={(e) => live({ rot: +e.target.value })} onPointerUp={commit} onKeyUp={commit} onDoubleClick={() => set({ rot: 0 })} /></Row>
    {(el.kind === "shape" || el.kind === "image") && <Row label={`Corners ${el.radius ?? 0}`}><input type="range" min={0} max={300} value={el.radius ?? 0} onChange={(e) => live({ radius: +e.target.value })} onPointerUp={commit} onKeyUp={commit} /></Row>}
    <Row label={`Opacity ${Math.round((el.opacity ?? 1) * 100)}%`}><input type="range" min={0.1} max={1} step={0.05} value={el.opacity ?? 1} onChange={(e) => live({ opacity: +e.target.value })} onPointerUp={commit} onKeyUp={commit} /></Row>
    <div className="row" style={{ marginTop: 10 }}>
      <button type="button" className="btn" onClick={() => layer(1)}>Forward</button>
      <button type="button" className="btn" onClick={() => layer(-1)}>Back</button>
      <button type="button" className="btn" onClick={dup}>Duplicate</button>
      <button type="button" className="btn danger" onClick={remove}>Delete</button>
    </div>
  </>);
}
