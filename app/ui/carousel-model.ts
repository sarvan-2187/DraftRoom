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

export function buildSlide(tplId: string, c: Copy, i: number, n: number, handle: string, keepBg?: Bg): SlideDoc {
  const t = tplById(tplId); const k = kindOf(i, n);
  const bg = t.bg(k);
  return { id: rid(), bg: keepBg?.image ? { ...bg, image: keepBg.image, overlay: bg.overlay ?? 0.35 } : bg, els: t.layout(c, k, i, n, handle) };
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
