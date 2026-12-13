/**
 * Carousel documents: each slide is a background plus positioned layers on a 1080x1350 page
 * (LinkedIn's 4:5 document size). Templates only produce a starting layout; after that every
 * layer is the user's to move, resize and restyle.
 */
export const W = 1080, H = 1350, M = 90;

export type Font = "sans" | "serif" | "display" | "mono";
export type Role = "title" | "body" | "handle" | "page" | "hint" | "deco" | "free";
export interface El {
  id: string; kind: "text" | "shape" | "image" | "graphic"; role: Role;
  x: number; y: number; w: number; h: number;
  text?: string; font?: Font; size?: number; weight?: number; color?: string;
  align?: "left" | "center" | "right"; lh?: number; caps?: boolean; italic?: boolean;
  fill?: string; radius?: number; opacity?: number; src?: string; border?: string;
  /** Rotation in degrees, around the layer's centre. */
  rot?: number;
  /** Graphic layers: which graphic, second colour, stroke width, amount (0-100), mirrored. */
  g?: string; fill2?: string; sw?: number; v?: number; flip?: boolean;
}
export interface Bg { color: string; image?: string; overlay?: number }
export interface SlideDoc { id: string; bg: Bg; els: El[] }
export interface Deck { template: string; handle: string; slides: SlideDoc[] }
export interface Copy { title: string; body: string }

export const FONT: Record<Font, string> = {
  sans: "var(--font-sans)", serif: "var(--font-serif), Georgia, serif",
  display: "var(--font-display), Impact, sans-serif", mono: "var(--font-mono)",
};

export const rid = () => Math.random().toString(36).slice(2, 10);

type Kind = "cover" | "mid" | "last";
interface Tpl {
  id: string; name: string; note: string; image?: boolean;
  /** A background picture that ships with the app (in public/carousel-bg). */
  preview?: string;
  swatch: [string, string, string];
  bg: (k: Kind) => Bg;
  layout: (c: Copy, k: Kind, i: number, n: number, handle: string) => El[];
}

const text = (role: Role, t: string, x: number, y: number, w: number, o: Partial<El>): El =>
  ({ id: rid(), kind: "text", role, text: t, x, y, w, h: 0, font: "sans", size: 46, weight: 400, color: "#000", align: "left", lh: 1.2, ...o });
const shape = (x: number, y: number, w: number, h: number, fill: string, o: Partial<El> = {}): El =>
  ({ id: rid(), kind: "shape", role: "deco", x, y, w, h, fill, radius: 0, ...o });

const gfx = (g: string, x: number, y: number, w: number, h: number, fill: string, o: Partial<El> = {}): El =>
  ({ id: rid(), kind: "graphic", role: "deco", g, x, y, w, h, fill, ...o });

/** Handle and page number in the corners; every template shares the same chrome positions. */
function chrome(handle: string, i: number, n: number, color: string, font: Font = "mono"): El[] {
  return [
    text("handle", handle, M, 70, 600, { font, size: 30, color }),
    text("page", `${i + 1} / ${n}`, W - M - 300, 70, 300, { font, size: 30, color, align: "right" }),
  ];
}
const swipe = (k: Kind, color: string, y = H - 130, align: El["align"] = "right") =>
  k === "cover" ? [text("hint", "Swipe →", M, y, W - 2 * M, { size: 34, color, align, weight: 500 })] : [];

export const TEMPLATES: Tpl[] = [
  {
    id: "ink", name: "Ink", note: "Dark, one magenta rule", swatch: ["#151219", "#f3eef6", "#ff5c9d"],
    bg: () => ({ color: "#151219" }),
    layout: (c, k, i, n, h) => [
      ...chrome(h, i, n, "#9d94a8"),
      shape(M, k === "mid" ? 250 : 470, 140, 14, "#ff5c9d"),
      text("title", c.title, M, k === "mid" ? 310 : 530, W - 2 * M, { size: k === "cover" ? 112 : 84, weight: 700, color: "#f3eef6", lh: 1.02 }),
      text("body", c.body, M, k === "mid" ? 640 : 900, W - 2 * M, { size: k === "cover" ? 46 : 44, color: k === "cover" ? "#b9b0c4" : "#e6e0ea", lh: 1.3 }),
      ...swipe(k, "#9d94a8"),
    ],
  },
  {
    id: "paper", name: "Paper", note: "Light and plain", swatch: ["#f7f5f2", "#1b1720", "#1b1720"],
    bg: () => ({ color: "#f7f5f2" }),
    layout: (c, k, i, n, h) => [
      ...chrome(h, i, n, "#6d6674"),
      text("title", c.title, M, k === "mid" ? 280 : 470, W - 2 * M, { size: k === "cover" ? 110 : 82, weight: 700, color: "#1b1720", lh: 1.02 }),
      shape(M, k === "mid" ? 600 : 830, W - 2 * M, 3, "#1b1720"),
      text("body", c.body, M, k === "mid" ? 650 : 880, W - 2 * M, { size: 44, color: "#3a3440", lh: 1.32 }),
      ...swipe(k, "#6d6674"),
    ],
  },
  {
    id: "brand", name: "Draftroom", note: "Magenta field, ink type", swatch: ["#ff5c9d", "#140b1d", "#fff1f6"],
    bg: () => ({ color: "#ff5c9d" }),
    layout: (c, k, i, n, h) => [
      ...chrome(h, i, n, "#3b1027"),
      text("title", c.title, M, k === "mid" ? 280 : 420, W - 2 * M, { size: k === "cover" ? 124 : 88, weight: 800, color: "#140b1d", lh: 0.98 }),
      shape(M, k === "mid" ? 640 : 900, W - 2 * M, k === "mid" ? 420 : 250, "#fff1f6", { radius: 28 }),
      text("body", c.body, M + 50, k === "mid" ? 690 : 950, W - 2 * M - 100, { size: 42, color: "#140b1d", lh: 1.3 }),
      ...swipe(k, "#3b1027", H - 110),
    ],
  },
  {
    id: "editorial", name: "Editorial", note: "Serif headline, magazine page", swatch: ["#ffffff", "#111014", "#d4245f"],
    bg: () => ({ color: "#ffffff" }),
    layout: (c, k, i, n, h) => [
      text("handle", h, M, 70, 600, { font: "serif", italic: true, size: 34, color: "#6b6670" }),
      text("page", String(i + 1).padStart(2, "0"), W - M - 200, 58, 200, { font: "serif", size: 56, color: "#d4245f", align: "right" }),
      shape(M, 150, W - 2 * M, 2, "#111014"),
      text("title", c.title, M, k === "mid" ? 260 : 380, W - 2 * M, { font: "serif", size: k === "cover" ? 140 : 100, color: "#111014", lh: 0.98 }),
      text("body", c.body, M, k === "mid" ? 700 : 950, W - 2 * M - 120, { size: 40, color: "#3c3842", lh: 1.4 }),
      ...swipe(k, "#d4245f"),
    ],
  },
  {
    id: "poster", name: "Poster", note: "Condensed caps on yellow", swatch: ["#ffd60a", "#111014", "#111014"],
    bg: () => ({ color: "#ffd60a" }),
    layout: (c, k, i, n, h) => [
      ...chrome(h, i, n, "#111014"),
      text("title", c.title, M, k === "mid" ? 220 : 300, W - 2 * M, { font: "display", caps: true, size: k === "cover" ? 190 : 132, color: "#111014", lh: 0.92 }),
      shape(M, k === "mid" ? 780 : 1000, 220, 20, "#111014"),
      text("body", c.body, M, k === "mid" ? 840 : 1060, W - 2 * M, { size: 42, weight: 500, color: "#111014", lh: 1.28 }),
      ...swipe(k, "#111014"),
    ],
  },
  {
    id: "split", name: "Split", note: "Colour block over white", swatch: ["#0f3d2e", "#ffffff", "#b6f09c"],
    bg: () => ({ color: "#ffffff" }),
    layout: (c, k, i, n, h) => [
      shape(0, 0, W, k === "mid" ? 560 : 820, "#0f3d2e"),
      ...chrome(h, i, n, "#b6f09c"),
      text("title", c.title, M, k === "mid" ? 200 : 300, W - 2 * M, { size: k === "cover" ? 108 : 78, weight: 700, color: "#ffffff", lh: 1.02 }),
      text("body", c.body, M, k === "mid" ? 640 : 900, W - 2 * M, { size: 44, color: "#0f3d2e", lh: 1.32 }),
      ...swipe(k, "#0f3d2e"),
    ],
  },
  {
    id: "stat", name: "Big number", note: "For a figure or a short claim", swatch: ["#0b3b3f", "#e9fff7", "#5cf2c2"],
    bg: () => ({ color: "#0b3b3f" }),
    layout: (c, k, i, n, h) => [
      ...chrome(h, i, n, "#8cc9c1"),
      text("title", c.title, M, k === "mid" ? 300 : 420, W - 2 * M, { font: "display", size: k === "cover" ? 170 : 150, color: "#5cf2c2", lh: 0.95 }),
      text("body", c.body, M, k === "mid" ? 760 : 940, W - 2 * M - 60, { size: 46, color: "#e9fff7", lh: 1.3 }),
      ...swipe(k, "#8cc9c1"),
    ],
  },
  {
    id: "note", name: "Card", note: "A white card on a soft field", swatch: ["#e9e4ff", "#ffffff", "#2a1f57"],
    bg: () => ({ color: "#e9e4ff" }),
    layout: (c, k, i, n, h) => [
      shape(70, 160, W - 140, H - 320, "#ffffff", { radius: 40, border: "3px solid #2a1f57" }),
      text("handle", h, M + 40, 220, 600, { size: 30, weight: 600, color: "#6b5fb0" }),
      text("page", `${i + 1} / ${n}`, W - M - 340, 220, 300, { size: 30, color: "#6b5fb0", align: "right" }),
      text("title", c.title, M + 40, k === "mid" ? 330 : 440, W - 2 * M - 80, { size: k === "cover" ? 96 : 74, weight: 700, color: "#2a1f57", lh: 1.04 }),
      text("body", c.body, M + 40, k === "mid" ? 640 : 820, W - 2 * M - 80, { size: 42, color: "#3d3466", lh: 1.34 }),
      ...swipe(k, "#2a1f57", H - 120, "center"),
    ],
  },
  {
    id: "sketch", name: "Sketch", note: "Warm paper with hand-drawn marks", swatch: ["#fbf7ef", "#1d1a22", "#ff5a36"],
    bg: () => ({ color: "#fbf7ef" }),
    layout: (c, k, i, n, h) => [
      ...chrome(h, i, n, "#7a7280"),
      ...(k === "mid" ? [gfx("sparkle", M, 230, 70, 70, "#ff5a36")] : k === "last" ? [gfx("check-circle", M, 260, 150, 150, "#ff5a36", { fill2: "#fbf7ef" })] : []),
      text("title", c.title, M, k === "cover" ? 360 : k === "mid" ? 330 : 470, W - 2 * M, { size: k === "cover" ? 112 : 84, weight: 800, color: "#1d1a22", lh: 1.02 }),
      gfx("squiggle", M, k === "cover" ? 720 : k === "mid" ? 560 : 680, 260, 44, "#ff5a36", { sw: 9 }),
      text("body", c.body, M, k === "cover" ? 810 : k === "mid" ? 640 : 770, W - 2 * M, { size: 44, color: "#3b3540", lh: 1.34 }),
      ...(k === "cover" ? [gfx("arrow-loop", W - M - 560, H - 250, 330, 170, "#1d1a22", { sw: 8 }), text("hint", "Swipe", W - M - 200, H - 180, 200, { size: 38, weight: 700, color: "#1d1a22", align: "right" })] : []),
    ],
  },
  {
    id: "pop", name: "Pop", note: "Electric blue with sparkles", swatch: ["#3b2bff", "#ffffff", "#ffd60a"],
    bg: () => ({ color: "#3b2bff" }),
    layout: (c, k, i, n, h) => [
      ...(k === "mid" ? [gfx("dot-grid", W - 330, H - 330, 300, 300, "#ffd60a", { opacity: 0.3 })] : []),
      ...(k === "last" ? [gfx("confetti", M, 150, W - 2 * M, 280, "#ffd60a", { fill2: "#ff7ac3" })] : []),
      ...chrome(h, i, n, "#c4bfff"),
      ...(k === "cover" ? [gfx("sparkle", W - M - 170, 170, 170, 170, "#ffd60a"), gfx("sparkle", W - M - 250, 340, 70, 70, "#ff7ac3")] : []),
      text("title", c.title, M, k === "cover" ? 430 : k === "mid" ? 260 : 500, W - 2 * M, { size: k === "cover" ? 120 : 86, weight: 800, color: "#ffffff", lh: 0.98 }),
      text("body", c.body, M, k === "cover" ? 900 : k === "mid" ? 620 : 820, W - 2 * M - 60, { size: 44, color: "#e2dfff", lh: 1.3 }),
      ...(k === "cover" ? [gfx("chevrons", W - M - 200, H - 170, 200, 80, "#ffd60a")] : []),
    ],
  },
  // ---- Picture templates: the background is part of the template, so the type is set for that picture.
  {
    id: "glow", name: "Glow", note: "Dark grain with a magenta glow", preview: "/carousel-bg/glow.jpg", swatch: ["#1a0117", "#fbf2f8", "#ff5c9d"],
    bg: () => ({ color: "#1a0117", image: "/carousel-bg/glow.jpg", overlay: 0 }),
    layout: (c, k, i, n, h) => [
      ...chrome(h, i, n, "#b79bb0"),
      shape(M, k !== "cover" ? 250 : 360, 120, 12, "#ff5c9d"),
      text("title", c.title, M, k !== "cover" ? 300 : 410, W - 2 * M, { size: k === "cover" ? 116 : 86, weight: 700, color: "#fbf2f8", lh: 1.0 }),
      text("body", c.body, M, k !== "cover" ? 520 : 820, W - 2 * M - 80, { size: 44, color: "#dcc8d6", lh: 1.32 }),
      ...swipe(k, "#ffd1e6", H - 130),
    ],
  },
  {
    id: "riso", name: "Riso", note: "Risograph pink with violet circles", preview: "/carousel-bg/riso.jpg", swatch: ["#fb63b1", "#1c0a2e", "#5b2bb8"],
    bg: () => ({ color: "#fb63b1", image: "/carousel-bg/riso.jpg", overlay: 0 }),
    // The circles fill the lower part, so the words stay in the top half.
    layout: (c, k, i, n, h) => [
      ...chrome(h, i, n, "#4a1240"),
      text("title", c.title, M, k !== "cover" ? 210 : 250, W - 2 * M, { font: "display", caps: true, size: k === "cover" ? 150 : 112, color: "#1c0a2e", lh: 0.94 }),
      text("body", c.body, M, k !== "cover" ? 420 : 640, W - 2 * M - 120, { size: 42, weight: 500, color: "#2b0f3f", lh: 1.3 }),
      ...swipe(k, "#ffffff", H - 140),
    ],
  },
  {
    id: "concrete", name: "Concrete", note: "Grey wall in late sun, serif type", preview: "/carousel-bg/concrete.jpg", swatch: ["#a0988e", "#211d1a", "#7a4a1e"],
    bg: () => ({ color: "#a0988e", image: "/carousel-bg/concrete.jpg", overlay: 0 }),
    layout: (c, k, i, n, h) => [
      text("handle", h, M, 70, 600, { font: "serif", italic: true, size: 36, color: "#3b342e" }),
      text("page", String(i + 1).padStart(2, "0"), W - M - 200, 58, 200, { font: "serif", size: 56, color: "#3b342e", align: "right" }),
      text("title", c.title, M, k !== "cover" ? 240 : 300, W - 2 * M - 60, { font: "serif", size: k === "cover" ? 132 : 98, color: "#211d1a", lh: 0.98 }),
      text("body", c.body, M, k !== "cover" ? 460 : 780, W - 2 * M - 220, { size: 40, weight: 500, color: "#2c2622", lh: 1.38 }),
      ...swipe(k, "#211d1a"),
    ],
  },
  {
    id: "desk", name: "Desk", note: "Paper on a desk, pencil and squiggle", preview: "/carousel-bg/desk.jpg", swatch: ["#e6d7c5", "#1d1a22", "#e0662a"],
    bg: () => ({ color: "#e6d7c5", image: "/carousel-bg/desk.jpg", overlay: 0 }),
    // The paper has a wooden edge and a pencil at the foot, so everything sits inside a wider margin.
    layout: (c, k, i, n, h) => [
      text("handle", h, M + 30, 100, 600, { font: "mono", size: 28, color: "#6f6458" }),
      text("page", `${i + 1} / ${n}`, W - M - 330, 100, 300, { font: "mono", size: 28, color: "#6f6458", align: "right" }),
      ...(k === "last" ? [gfx("check-circle", M + 30, 250, 130, 130, "#e0662a", { fill2: "#f4ece1" })] : []),
      text("title", c.title, M + 30, k === "cover" ? 320 : k === "mid" ? 260 : 430, W - 2 * M - 60, { size: k === "cover" ? 104 : 80, weight: 800, color: "#1d1a22", lh: 1.02 }),
      gfx("underline", M + 30, k === "cover" ? 660 : k === "mid" ? 480 : 560, 300, 50, "#e0662a", { sw: 8 }),
      text("body", c.body, M + 30, k === "cover" ? 760 : k === "mid" ? 570 : 650, W - 2 * M - 60, { size: 42, color: "#3a332d", lh: 1.36 }),
      ...(k === "cover" ? [gfx("arrow", W - M - 220, H - 290, 190, 60, "#1d1a22", { sw: 7 })] : []),
    ],
  },
  {
    id: "blueprint", name: "Blueprint", note: "Navy grid for how-tos and tech", preview: "/carousel-bg/blueprint.jpg", swatch: ["#00183a", "#ffffff", "#7fb2ff"],
    bg: () => ({ color: "#00183a", image: "/carousel-bg/blueprint.jpg", overlay: 0 }),
    layout: (c, k, i, n, h) => [
      ...chrome(h, i, n, "#8fb4e8"),
      text("hint", k === "cover" ? "GUIDE" : k === "last" ? "SUMMARY" : `STEP ${String(i).padStart(2, "0")}`, M, k !== "cover" ? 230 : 330, 600, { role: "deco", font: "mono", size: 30, weight: 500, color: "#7fb2ff" }),
      text("title", c.title, M, k !== "cover" ? 290 : 400, W - 2 * M, { size: k === "cover" ? 108 : 82, weight: 700, color: "#ffffff", lh: 1.02 }),
      gfx("dashed", M, k !== "cover" ? 440 : 760, W - 2 * M, 24, "#7fb2ff", { sw: 5, opacity: 0.8 }),
      text("body", c.body, M, k !== "cover" ? 500 : 830, W - 2 * M - 60, { size: 42, color: "#d3e0f7", lh: 1.36 }),
      ...swipe(k, "#7fb2ff"),
    ],
  },
  {
    id: "photo", name: "Photo", note: "Your image full-bleed, text at the foot", image: true, swatch: ["#2b2630", "#ffffff", "#ff5c9d"],
    bg: () => ({ color: "#2b2630", overlay: 0.45 }),
    layout: (c, k, i, n, h) => [
      ...chrome(h, i, n, "#ffffffcc"),
      text("title", c.title, M, k === "mid" ? 640 : 700, W - 2 * M, { size: k === "cover" ? 112 : 80, weight: 700, color: "#ffffff", lh: 1.02 }),
      text("body", c.body, M, k === "mid" ? 960 : 1060, W - 2 * M, { size: 42, color: "#f1edf4", lh: 1.3 }),
      ...swipe(k, "#ffffffcc", H - 110),
    ],
  },
];

export const tplById = (id: string) => TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
const kindOf = (i: number, n: number): Kind => (i === 0 ? "cover" : i === n - 1 && n > 2 ? "last" : "mid");

// ---- Text height, so a long headline pushes what sits under it down instead of running into it.
let ctx: CanvasRenderingContext2D | null | undefined;
const FALLBACK_W: Record<Font, number> = { sans: 0.56, serif: 0.46, display: 0.44, mono: 0.6 };
function fontFamily(f: Font): string | null {
  if (typeof document === "undefined") return null;
  const v = { sans: "--font-sans", serif: "--font-serif", display: "--font-display", mono: "--font-mono" }[f];
  return getComputedStyle(document.documentElement).getPropertyValue(v).trim() || null;
}
/** Lines a text layer wraps to: measured with the real font in the browser, estimated elsewhere. */
export function lineCount(el: El): number {
  const words = (el.text ?? "").split(/\s+/).filter(Boolean);
  if (!words.length) return 1;
  const size = el.size ?? 46, font = el.font ?? "sans";
  if (ctx === undefined) ctx = typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;
  const fam = fontFamily(font);
  const width = (t: string) => {
    const s = el.caps ? t.toUpperCase() : t;
    if (ctx && fam) { ctx.font = `${el.italic ? "italic " : ""}${el.weight ?? 400} ${size}px ${fam}`; return ctx.measureText(s).width; }
    return s.length * size * FALLBACK_W[font] * ((el.weight ?? 400) >= 700 ? 1.06 : 1);
  };
  let lines = 1, cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (cur && width(next) > el.w) { lines++; cur = w; } else cur = next;
  }
  return lines;
}
export const textHeight = (el: El) => lineCount(el) * (el.size ?? 46) * (el.lh ?? 1.2);

const GAP = 56;
/**
 * Move the layers under the title (rules, cards, squiggles and the body) down when a long title would reach them,
 * and stretch a colour block that frames the title. If the body would then fall off the page, shrink the title.
 */
function flow(els: El[], pass = 0): El[] {
  const title = els.find((e) => e.role === "title" && e.kind === "text");
  const body = els.find((e) => e.role === "body" && e.kind === "text");
  if (!title || !body || body.y <= title.y) return els;
  const below = els.filter((e) => e !== title && e.y > title.y && e.y <= body.y && (e.role === "body" || e.role === "deco"));
  const first = Math.min(...below.map((e) => e.y));
  const dy = Math.max(0, Math.round(title.y + textHeight(title) + GAP - first));
  if (!dy) return els;
  if (pass < 4 && body.y + dy + textHeight(body) > H - 150) {
    return flow(els.map((e) => (e === title ? { ...e, size: Math.round((e.size ?? 46) * 0.88) } : e)), pass + 1);
  }
  return els.map((e) => {
    if (below.includes(e)) return { ...e, y: e.y + dy };
    const frames = e.kind === "shape" && e.y < title.y && e.y + e.h > title.y && e.y + e.h <= body.y;
    return frames ? { ...e, h: e.h + dy } : e;
  });
}

export function buildSlide(tplId: string, c: Copy, i: number, n: number, handle: string, keepBg?: Bg): SlideDoc {
  const t = tplById(tplId); const k = kindOf(i, n);
  const bg = t.bg(k);
  const own = keepBg?.image && !keepBg.image.startsWith("/carousel-bg/") ? keepBg.image : undefined;
  return { id: rid(), bg: own ? { ...bg, image: own, overlay: bg.overlay || 0.35 } : bg, els: flow(t.layout(c, k, i, n, handle)) };
}

export const buildDeck = (tplId: string, copy: Copy[], handle: string): Deck =>
  ({ template: tplId, handle, slides: copy.map((c, i) => buildSlide(tplId, c, i, copy.length, handle)) });

/** The words on a slide, so a template switch or a re-number keeps what the user wrote. */
export function copyOf(s: SlideDoc): Copy {
  const get = (r: Role) => s.els.find((e) => e.role === r && e.kind === "text")?.text ?? "";
  return { title: get("title"), body: get("body") };
}

/** Re-lay every slide in a template; text survives, hand-added layers are carried over on top. */
export function restyle(d: Deck, tplId: string): Deck {
  const n = d.slides.length;
  return {
    ...d, template: tplId,
    slides: d.slides.map((s, i) => {
      const fresh = buildSlide(tplId, copyOf(s), i, n, d.handle, s.bg);
      return { ...fresh, id: s.id, els: [...fresh.els, ...s.els.filter((e) => e.role === "free")] };
    }),
  };
}

/** Keep page numbers and the handle right after adding, deleting or reordering slides. */
export function renumber(d: Deck): Deck {
  const n = d.slides.length;
  return {
    ...d, slides: d.slides.map((s, i) => ({
      ...s, els: s.els.map((e) => e.role === "page" ? { ...e, text: /\//.test(e.text ?? "") ? `${i + 1} / ${n}` : String(i + 1).padStart(2, "0") }
        : e.role === "handle" ? { ...e, text: d.handle } : e),
    })),
  };
}
