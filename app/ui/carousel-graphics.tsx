/**
 * Vector graphics for carousel slides. Each one is drawn for the size it is placed at, so arrows
 * keep their heads, squiggles add waves instead of stretching, and strokes stay even.
 * `a` is the main colour, `b` the second one, `sw` the stroke width in slide pixels.
 */
import type { ReactNode } from "react";

export type GCat = "Arrows" | "Lines" | "Shapes" | "Marks" | "Icons" | "Data" | "Decor";
export const GCATS: GCat[] = ["Arrows", "Lines", "Shapes", "Marks", "Icons", "Data", "Decor"];

type Draw = (w: number, h: number, a: string, b: string, sw: number, v: number) => ReactNode;
export interface Graphic {
  id: string; name: string; cat: GCat;
  size: [number, number];
  /** Default stroke width in slide pixels; absent when the graphic is a filled shape. */
  sw?: number;
  /** What the second colour is for: drawn on top of the first, or a faint track behind it. */
  b?: "on" | "track" | "alt";
  /** Uses the Amount slider (0 to 100). */
  value?: boolean;
  /** Starts semi-transparent, like a highlighter. */
  opacity?: number;
  draw: Draw;
}

const S = (sw: number, a: string) => ({ fill: "none", stroke: a, strokeWidth: sw, strokeLinecap: "round" as const, strokeLinejoin: "round" as const });

/** Arrowhead at (x, y) pointing along (dx, dy). */
function head(x: number, y: number, dx: number, dy: number, len: number) {
  const m = Math.hypot(dx, dy) || 1, ux = dx / m, uy = dy / m;
  const bx = x - ux * len, by = y - uy * len, px = -uy * len * 0.75, py = ux * len * 0.75;
  return `M${bx + px},${by + py} L${x},${y} L${bx - px},${by - py}`;
}

/** A 24-unit icon centred in the box, with the stroke kept at `sw` slide pixels. */
function icon(w: number, h: number, sw: number, body: (k: number) => ReactNode) {
  const s = Math.min(w, h), k = s / 24;
  return <g transform={`translate(${(w - s) / 2} ${(h - s) / 2}) scale(${k})`}>{body(sw / k)}</g>;
}
const ic = (paths: string[], extra?: (a: string, b: string, t: number) => ReactNode): Draw =>
  (w, h, a, b, sw) => icon(w, h, sw, (t) => <>{paths.map((d, i) => <path key={i} d={d} {...S(t, a)} />)}{extra?.(a, b, t)}</>);

function starPts(w: number, h: number, n: number, inner: number) {
  const cx = w / 2, cy = h / 2, pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? inner : 1, t = (Math.PI * i) / n - Math.PI / 2;
    pts.push(`${cx + Math.cos(t) * (w / 2) * r},${cy + Math.sin(t) * (h / 2) * r}`);
  }
  return pts.join(" ");
}

export const GRAPHICS: Graphic[] = [
  // ---- Arrows
  { id: "arrow", name: "Arrow", cat: "Arrows", size: [360, 120], sw: 14, draw: (w, h, a, _b, sw) => {
    const y = h / 2, x1 = w - sw, l = Math.min(h / 2 - sw / 2, Math.max(28, sw * 3));
    return <path d={`M${sw},${y} L${x1},${y} ${head(x1, y, 1, 0, l)}`} {...S(sw, a)} />;
  } },
  { id: "arrow-down", name: "Arrow down", cat: "Arrows", size: [120, 300], sw: 14, draw: (w, h, a, _b, sw) => {
    const x = w / 2, y1 = h - sw, l = Math.min(w / 2 - sw / 2, Math.max(28, sw * 3));
    return <path d={`M${x},${sw} L${x},${y1} ${head(x, y1, 0, 1, l)}`} {...S(sw, a)} />;
  } },
  { id: "arrow-curve", name: "Curved arrow", cat: "Arrows", size: [340, 240], sw: 12, draw: (w, h, a, _b, sw) => {
    const sx = sw, sy = h - sw, cx = w * 0.35, cy = -h * 0.15, ex = w - sw * 1.5, ey = h * 0.5;
    return <path d={`M${sx},${sy} Q${cx},${cy} ${ex},${ey} ${head(ex, ey, ex - cx, ey - cy, Math.max(26, sw * 3))}`} {...S(sw, a)} />;
  } },
  { id: "arrow-loop", name: "Loop arrow", cat: "Arrows", size: [380, 220], sw: 10, draw: (w, h, a, _b, sw) => {
    const ex = w - sw * 1.5, ey = h * 0.62;
    const d = `M${sw},${h * 0.55} C${w * 0.22},${h * 0.2} ${w * 0.5},${h * 0.1} ${w * 0.5},${h * 0.32} C${w * 0.5},${h * 0.55} ${w * 0.3},${h * 0.55} ${w * 0.34},${h * 0.36} C${w * 0.4},${h * 0.12} ${w * 0.75},${h * 0.2} ${ex},${ey}`;
    return <path d={`${d} ${head(ex, ey, ex - w * 0.75, ey - h * 0.2, Math.max(24, sw * 3))}`} {...S(sw, a)} />;
  } },
  { id: "chevrons", name: "Swipe chevrons", cat: "Arrows", size: [240, 100], sw: 14, draw: (w, h, a, _b, sw) => {
    const n = 3, step = (w - sw * 2) / n, ch = Math.min(h / 2 - sw, step * 0.9);
    return <>{Array.from({ length: n }, (_, i) => {
      const x = sw + i * step + step * 0.25;
      return <path key={i} d={`M${x},${h / 2 - ch} L${x + ch * 0.8},${h / 2} L${x},${h / 2 + ch}`} {...S(sw, a)} opacity={0.4 + 0.3 * i} />;
    })}</>;
  } },
  { id: "arrow-circle", name: "Arrow in circle", cat: "Arrows", size: [180, 180], b: "on", draw: (w, h, a, b) =>
    icon(w, h, 0, () => <><circle cx={12} cy={12} r={12} fill={a} /><path d="M7 12h9.5M13 8l4 4-4 4" {...S(2, b)} /></>) },

  // ---- Lines
  { id: "squiggle", name: "Squiggle", cat: "Lines", size: [420, 70], sw: 10, draw: (w, h, a, _b, sw) => {
    const amp = Math.max(4, h / 2 - sw), p = Math.max(30, amp * 2.4), n = Math.max(1, Math.round((w - sw * 2) / p)), step = (w - sw * 2) / n;
    let d = `M${sw},${h / 2}`;
    for (let i = 0; i < n; i++) d += ` q${step / 4},${-amp * 1.3} ${step / 2},0 t${step / 2},0`;
    return <path d={d} {...S(sw, a)} />;
  } },
  { id: "zigzag", name: "Zigzag", cat: "Lines", size: [420, 60], sw: 9, draw: (w, h, a, _b, sw) => {
    const amp = Math.max(4, h / 2 - sw), n = Math.max(2, Math.round((w - sw * 2) / (amp * 2))), step = (w - sw * 2) / n;
    const pts = Array.from({ length: n + 1 }, (_, i) => `${sw + i * step},${h / 2 + (i % 2 ? amp : -amp)}`);
    return <polyline points={pts.join(" ")} {...S(sw, a)} />;
  } },
  { id: "dashed", name: "Dashed line", cat: "Lines", size: [420, 30], sw: 8, draw: (w, h, a, _b, sw) =>
    <line x1={sw} y1={h / 2} x2={w - sw} y2={h / 2} {...S(sw, a)} strokeDasharray={`${sw * 2.2} ${sw * 2}`} /> },
  { id: "double", name: "Double rule", cat: "Lines", size: [420, 30], sw: 4, draw: (w, h, a, _b, sw) =>
    <><line x1={0} y1={sw / 2} x2={w} y2={sw / 2} stroke={a} strokeWidth={sw} /><line x1={0} y1={h - sw / 2} x2={w} y2={h - sw / 2} stroke={a} strokeWidth={sw} /></> },
  { id: "underline", name: "Hand underline", cat: "Lines", size: [440, 60], sw: 9, draw: (w, h, a, _b, sw) =>
    <path d={`M${sw},${h * 0.45} Q${w * 0.5},${h * 0.1} ${w - sw},${h * 0.35} M${w * 0.08},${h * 0.85} Q${w * 0.5},${h * 0.5} ${w * 0.88},${h * 0.72}`} {...S(sw, a)} /> },
  { id: "highlight", name: "Highlighter", cat: "Lines", size: [440, 80], opacity: 0.45, draw: (w, h, a) =>
    <path d={`M${w * 0.01},${h * 0.18} L${w * 0.5},${h * 0.06} L${w * 0.99},${h * 0.12} L${w},${h * 0.86} L${w * 0.45},${h * 0.96} L0,${h * 0.9} Z`} fill={a} /> },
  { id: "dots-row", name: "Dotted line", cat: "Lines", size: [420, 24], draw: (w, h, a) => {
    const r = h / 2, n = Math.max(2, Math.floor(w / (r * 3.2))), step = (w - 2 * r) / (n - 1);
    return <>{Array.from({ length: n }, (_, i) => <circle key={i} cx={r + i * step} cy={r} r={r} fill={a} />)}</>;
  } },

  // ---- Shapes
  { id: "circle", name: "Circle", cat: "Shapes", size: [240, 240], draw: (w, h, a) => <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={a} /> },
  { id: "ring", name: "Ring", cat: "Shapes", size: [240, 240], sw: 14, draw: (w, h, a, _b, sw) => <ellipse cx={w / 2} cy={h / 2} rx={w / 2 - sw / 2} ry={h / 2 - sw / 2} fill="none" stroke={a} strokeWidth={sw} /> },
  { id: "triangle", name: "Triangle", cat: "Shapes", size: [240, 210], draw: (w, h, a) => <polygon points={`${w / 2},0 ${w},${h} 0,${h}`} fill={a} /> },
  { id: "star", name: "Star", cat: "Shapes", size: [240, 230], draw: (w, h, a) => <polygon points={starPts(w, h * 1.05, 5, 0.45)} fill={a} transform={`translate(0 ${h * 0.03})`} /> },
  { id: "sparkle", name: "Sparkle", cat: "Shapes", size: [160, 160], draw: (w, h, a) => {
    const cx = w / 2, cy = h / 2;
    return <path d={`M${cx},0 Q${cx},${cy} ${w},${cy} Q${cx},${cy} ${cx},${h} Q${cx},${cy} 0,${cy} Q${cx},${cy} ${cx},0 Z`} fill={a} />;
  } },
  { id: "burst", name: "Burst badge", cat: "Shapes", size: [280, 280], draw: (w, h, a) => <polygon points={starPts(w, h, 18, 0.84)} fill={a} /> },
  { id: "blob", name: "Blob", cat: "Shapes", size: [320, 280], draw: (w, h, a) =>
    <path d={`M${w * 0.52},${h * 0.02} C${w * 0.8},${h * 0.0} ${w * 1.0},${h * 0.22} ${w * 0.97},${h * 0.5} C${w * 0.95},${h * 0.8} ${w * 0.72},${h * 1.0} ${w * 0.45},${h * 0.97} C${w * 0.18},${h * 0.94} ${w * 0.0},${h * 0.74} ${w * 0.03},${h * 0.46} C${w * 0.06},${h * 0.2} ${w * 0.26},${h * 0.04} ${w * 0.52},${h * 0.02} Z`} fill={a} /> },
  { id: "arch", name: "Arch", cat: "Shapes", size: [240, 320], draw: (w, h, a) => <path d={`M0,${h} L0,${w / 2} A${w / 2},${w / 2} 0 0 1 ${w},${w / 2} L${w},${h} Z`} fill={a} /> },
  { id: "half", name: "Half circle", cat: "Shapes", size: [300, 150], draw: (w, h, a) => <path d={`M0,${h} A${w / 2},${h} 0 0 1 ${w},${h} Z`} fill={a} /> },
  { id: "hexagon", name: "Hexagon", cat: "Shapes", size: [240, 210], draw: (w, h, a) => <polygon points={`${w * 0.25},0 ${w * 0.75},0 ${w},${h / 2} ${w * 0.75},${h} ${w * 0.25},${h} 0,${h / 2}`} fill={a} /> },
  { id: "plus", name: "Plus", cat: "Shapes", size: [160, 160], sw: 26, draw: (w, h, a, _b, sw) => <path d={`M${w / 2},${sw / 2} V${h - sw / 2} M${sw / 2},${h / 2} H${w - sw / 2}`} {...S(sw, a)} /> },
  { id: "tag", name: "Tag", cat: "Shapes", size: [320, 110], draw: (w, h, a) => <polygon points={`0,0 ${w - h * 0.4},0 ${w},${h / 2} ${w - h * 0.4},${h} 0,${h}`} fill={a} /> },

  // ---- Marks
  { id: "check", name: "Tick", cat: "Marks", size: [180, 150], sw: 20, draw: (w, h, a, _b, sw) => <path d={`M${sw},${h * 0.55} L${w * 0.38},${h - sw} L${w - sw},${sw}`} {...S(sw, a)} /> },
  { id: "cross", name: "Cross", cat: "Marks", size: [150, 150], sw: 20, draw: (w, h, a, _b, sw) => <path d={`M${sw},${sw} L${w - sw},${h - sw} M${w - sw},${sw} L${sw},${h - sw}`} {...S(sw, a)} /> },
  { id: "check-circle", name: "Tick in circle", cat: "Marks", size: [170, 170], b: "on", draw: (w, h, a, b) =>
    icon(w, h, 0, () => <><circle cx={12} cy={12} r={12} fill={a} /><path d="M6.8 12.4l3.4 3.3 7-7.2" {...S(2.6, b)} /></>) },
  { id: "cross-circle", name: "Cross in circle", cat: "Marks", size: [170, 170], b: "on", draw: (w, h, a, b) =>
    icon(w, h, 0, () => <><circle cx={12} cy={12} r={12} fill={a} /><path d="M8 8l8 8M16 8l-8 8" {...S(2.6, b)} /></>) },
  { id: "scribble-circle", name: "Hand circle", cat: "Marks", size: [460, 200], sw: 8, draw: (w, h, a, _b, sw) => {
    const rx = w / 2 - sw, ry = h / 2 - sw, cx = w / 2, cy = h / 2;
    return <path d={`M${cx + rx * 0.55},${cy - ry * 0.95} C${cx + rx * 1.15},${cy - ry * 0.7} ${cx + rx * 1.05},${cy + ry * 0.95} ${cx},${cy + ry} C${cx - rx * 1.1},${cy + ry * 1.0} ${cx - rx * 1.05},${cy - ry * 0.95} ${cx - rx * 0.05},${cy - ry} C${cx + rx * 0.4},${cy - ry * 1.02} ${cx + rx * 0.75},${cy - ry * 0.8} ${cx + rx * 0.85},${cy - ry * 0.55}`} {...S(sw, a)} />;
  } },
  { id: "quote", name: "Quote marks", cat: "Marks", size: [200, 150], draw: (w, h, a) => {
    // Two "66" marks: a ball at the foot with a tail sweeping up and to the right.
    const r = Math.min(w / 4.8, h / 3.6), cy = h - r;
    const mark = (cx: number) => <g key={cx}>
      <circle cx={cx} cy={cy} r={r} fill={a} />
      <path d={`M${cx - r},${cy} C${cx - r},${cy - r * 2.2} ${cx - r * 0.1},${cy - r * 3.1} ${cx + r * 1.05},${cy - r * 3.4} C${cx + r * 0.2},${cy - r * 2.7} ${cx - r * 0.05},${cy - r * 1.9} ${cx + r * 0.2},${cy - r * 0.9} Z`} fill={a} />
    </g>;
    return <>{mark(r)}{mark(w - r * 1.6)}</>;
  } },
  { id: "bubble", name: "Speech bubble", cat: "Marks", size: [360, 260], draw: (w, h, a) => {
    const bh = h * 0.78, r = Math.min(36, bh / 3);
    return <path d={`M${r},0 H${w - r} Q${w},0 ${w},${r} V${bh - r} Q${w},${bh} ${w - r},${bh} H${w * 0.36} L${w * 0.16},${h} L${w * 0.2},${bh} H${r} Q0,${bh} 0,${bh - r} V${r} Q0,0 ${r},0 Z`} fill={a} />;
  } },
  { id: "corners", name: "Frame corners", cat: "Marks", size: [500, 300], sw: 8, draw: (w, h, a, _b, sw) => {
    const l = Math.min(w, h) * 0.22, o = sw / 2;
    return <path d={`M${o},${l} V${o} H${l} M${w - l},${o} H${w - o} V${l} M${w - o},${h - l} V${h - o} H${w - l} M${l},${h - o} H${o} V${h - l}`} {...S(sw, a)} />;
  } },

  // ---- Icons
  { id: "bulb", name: "Idea", cat: "Icons", size: [180, 180], sw: 12, draw: ic(["M9 18h6", "M10 21h4", "M12 3a6 6 0 0 0-3.8 10.6c.8.7 1.3 1.5 1.3 2.4h5c0-.9.5-1.7 1.3-2.4A6 6 0 0 0 12 3z"]) },
  { id: "target", name: "Target", cat: "Icons", size: [180, 180], sw: 12, draw: ic([], (a, _b, t) => <><circle cx={12} cy={12} r={9.5} {...S(t, a)} /><circle cx={12} cy={12} r={5.5} {...S(t, a)} /><circle cx={12} cy={12} r={1.8} fill={a} /></>) },
  { id: "bolt", name: "Lightning", cat: "Icons", size: [180, 180], draw: (w, h, a) => icon(w, h, 0, () => <path d="M13.5 1.5 4 14h7l-1.5 8.5L19 10h-7z" fill={a} />) },
  { id: "heart", name: "Heart", cat: "Icons", size: [180, 180], draw: (w, h, a) => icon(w, h, 0, () => <path d="M12 21s-8.5-5-8.5-11.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.8C20.5 16 12 21 12 21z" fill={a} />) },
  { id: "trend", name: "Growth", cat: "Icons", size: [200, 180], sw: 12, draw: ic(["M3 17l6-6 4 4 8-8", "M15 7h6v6"]) },
  { id: "clock", name: "Time", cat: "Icons", size: [180, 180], sw: 12, draw: ic(["M12 7v5l3.5 2"], (a, _b, t) => <circle cx={12} cy={12} r={9.5} {...S(t, a)} />) },
  { id: "flag", name: "Flag", cat: "Icons", size: [180, 180], sw: 12, draw: ic(["M5 22V3", "M5 4h12l-2.5 4.5L17 13H5"]) },
  { id: "search", name: "Search", cat: "Icons", size: [180, 180], sw: 12, draw: ic(["M16 16l5 5"], (a, _b, t) => <circle cx={10.5} cy={10.5} r={7} {...S(t, a)} />) },
  { id: "chat", name: "Chat", cat: "Icons", size: [180, 180], sw: 12, draw: ic(["M4 5h16v11H10l-5 4v-4H4z"]) },
  { id: "pin", name: "Place", cat: "Icons", size: [180, 180], sw: 12, draw: ic(["M12 21.5s-7-6.3-7-12a7 7 0 0 1 14 0c0 5.7-7 12-7 12z"], (a, _b, t) => <circle cx={12} cy={9.5} r={2.6} {...S(t, a)} />) },
  { id: "crown", name: "Crown", cat: "Icons", size: [200, 180], draw: (w, h, a) => icon(w, h, 0, () => <path d="M2.5 7.5l5 4.5L12 4l4.5 8 5-4.5L19.5 19h-15z" fill={a} />) },
  { id: "flame", name: "Flame", cat: "Icons", size: [180, 180], draw: (w, h, a) => icon(w, h, 0, () => <path d="M12 23c4.4 0 7.5-3 7.5-7.3 0-5.2-4.6-7.6-5-13.2C11.3 4.6 9 8 9.3 11.4 8 10.6 7.1 9.3 6.9 7.6 5 9.6 4.5 12.6 4.5 15.6 4.5 20 7.6 23 12 23z" fill={a} />) },
  { id: "warning", name: "Warning", cat: "Icons", size: [190, 180], sw: 12, draw: ic(["M12 3 2 20.5h20z", "M12 10v5", "M12 17.8v.2"]) },
  { id: "person", name: "Person", cat: "Icons", size: [180, 180], sw: 12, draw: ic(["M4 21c0-4.2 3.6-6.5 8-6.5s8 2.3 8 6.5"], (a, _b, t) => <circle cx={12} cy={7.5} r={4.2} {...S(t, a)} />) },
  { id: "rocket", name: "Launch", cat: "Icons", size: [180, 180], sw: 12, draw: ic(["M12 2.5c3.5 2.6 5 6.5 4.4 11.5H7.6C7 9 8.5 5.1 12 2.5z", "M7.6 14 4.5 17l3.5.5M16.4 14l3.1 3-3.5.5", "M10 18l2 3.5 2-3.5"], (a, _b, t) => <circle cx={12} cy={9} r={1.8} {...S(t, a)} />) },

  // ---- Data
  { id: "progress", name: "Progress bar", cat: "Data", size: [600, 56], b: "track", value: true, draw: (w, h, a, b, _sw, v) =>
    <><rect width={w} height={h} rx={h / 2} fill={b} /><rect width={Math.max(h, (w * v) / 100)} height={h} rx={h / 2} fill={a} /></> },
  { id: "donut", name: "Donut", cat: "Data", size: [260, 260], sw: 40, b: "track", value: true, draw: (w, h, a, b, sw, v) => {
    const r = Math.min(w, h) / 2 - sw / 2, c = 2 * Math.PI * r;
    return <g transform={`rotate(-90 ${w / 2} ${h / 2})`}>
      <circle cx={w / 2} cy={h / 2} r={r} fill="none" stroke={b} strokeWidth={sw} />
      <circle cx={w / 2} cy={h / 2} r={r} fill="none" stroke={a} strokeWidth={sw} strokeDasharray={`${(c * v) / 100} ${c}`} strokeLinecap={v > 0 && v < 100 ? "round" : "butt"} />
    </g>;
  } },
  { id: "bars", name: "Bar chart", cat: "Data", size: [320, 240], b: "track", value: true, draw: (w, h, a, b, _sw, v) => {
    const n = 4, gap = w * 0.06, bw = (w - gap * (n - 1)) / n, hs = [0.35, 0.55, 0.45, Math.max(0.05, v / 100)];
    return <>{hs.map((k, i) => <rect key={i} x={i * (bw + gap)} y={h - h * k} width={bw} height={h * k} rx={Math.min(12, bw / 4)} fill={i === n - 1 ? a : b} />)}</>;
  } },
  { id: "compare", name: "Before / after", cat: "Data", size: [360, 260], b: "track", value: true, draw: (w, h, a, b, _sw, v) => {
    const bw = w * 0.4;
    return <><rect x={0} y={h * 0.55} width={bw} height={h * 0.45} rx={14} fill={b} /><rect x={w - bw} y={h - h * Math.max(0.08, v / 100)} width={bw} height={h * Math.max(0.08, v / 100)} rx={14} fill={a} /></>;
  } },

  // ---- Decor
  { id: "dot-grid", name: "Dot grid", cat: "Decor", size: [300, 300], draw: (w, h, a) => {
    const g = 36, r = 5, cols = Math.max(1, Math.floor(w / g)), rows = Math.max(1, Math.floor(h / g)), out: ReactNode[] = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) out.push(<circle key={`${i}-${j}`} cx={g / 2 + i * g} cy={g / 2 + j * g} r={r} fill={a} />);
    return <>{out}</>;
  } },
  { id: "halftone", name: "Halftone", cat: "Decor", size: [400, 300], draw: (w, h, a) => {
    const g = 30, cols = Math.max(1, Math.floor(w / g)), rows = Math.max(1, Math.floor(h / g)), out: ReactNode[] = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const r = (g / 2 - 1) * (1 - (i / cols + j / rows) / 2);
      if (r > 1.2) out.push(<circle key={`${i}-${j}`} cx={g / 2 + i * g} cy={g / 2 + j * g} r={r} fill={a} />);
    }
    return <>{out}</>;
  } },
  { id: "stripes", name: "Stripes", cat: "Decor", size: [300, 300], draw: (w, h, a) => {
    const g = 34, out: ReactNode[] = [];
    for (let x = -h; x < w; x += g) out.push(<line key={x} x1={x} y1={h} x2={x + h} y2={0} stroke={a} strokeWidth={10} />);
    return <><defs><clipPath id={`st${w}x${h}`}><rect width={w} height={h} /></clipPath></defs><g clipPath={`url(#st${w}x${h})`}>{out}</g></>;
  } },
  { id: "confetti", name: "Confetti", cat: "Decor", size: [420, 300], b: "alt", draw: (w, h, a, b) => {
    const bits: [number, number, number, number][] = [[0.08, 0.2, 0, 20], [0.3, 0.08, 1, 40], [0.55, 0.3, 2, -30], [0.82, 0.12, 0, 10], [0.18, 0.62, 1, 70], [0.45, 0.78, 2, 15], [0.7, 0.58, 0, -45], [0.92, 0.82, 1, 30], [0.36, 0.45, 0, 60], [0.62, 0.95, 1, -10]];
    const s = Math.min(w, h) * 0.07;
    return <>{bits.map(([x, y, k, rot], i) => {
      const cx = x * w, cy = y * h, c = i % 2 ? b : a;
      return <g key={i} transform={`rotate(${rot} ${cx} ${cy})`}>
        {k === 0 ? <rect x={cx - s} y={cy - s / 3} width={s * 2} height={s / 1.5} rx={s / 3} fill={c} />
          : k === 1 ? <circle cx={cx} cy={cy} r={s / 1.6} fill={c} />
            : <polygon points={`${cx},${cy - s} ${cx + s},${cy + s * 0.7} ${cx - s},${cy + s * 0.7}`} fill={c} />}
      </g>;
    })}</>;
  } },
  { id: "rays", name: "Sun rays", cat: "Decor", size: [300, 300], sw: 10, draw: (w, h, a, _b, sw) => {
    const cx = w / 2, cy = h / 2, R = Math.min(w, h) / 2 - sw, r = R * 0.45;
    return <>{Array.from({ length: 12 }, (_, i) => {
      const t = (i / 12) * Math.PI * 2;
      return <line key={i} x1={cx + Math.cos(t) * r} y1={cy + Math.sin(t) * r} x2={cx + Math.cos(t) * R} y2={cy + Math.sin(t) * R} {...S(sw, a)} />;
    })}</>;
  } },
];

export const gById = (id?: string) => GRAPHICS.find((g) => g.id === id);

/** The SVG for a graphic layer at its placed size. */
export function GraphicSvg({ g, w, h, a, b, sw, v, flip }: { g: string; w: number; h: number; a: string; b: string; sw?: number; v?: number; flip?: boolean }) {
  const def = gById(g);
  if (!def || w <= 0 || h <= 0) return null;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} overflow="visible" aria-hidden="true" style={{ display: "block", transform: flip ? "scaleX(-1)" : undefined }}>
      {def.draw(w, h, a, b, sw ?? def.sw ?? 0, v ?? 70)}
    </svg>
  );
}
