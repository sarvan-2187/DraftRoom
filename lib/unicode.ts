// LinkedIn has no rich text. The convention is Unicode "Mathematical Alphanumeric Symbols"
// (the block Cambria Math is built for): they look bold/italic/serif/mono in any feed.
// Trade-off: screen readers spell them out and search does not index them. Use sparingly.

export interface StyleDef { id: string; label: string; sample: string; upper?: number; lower?: number; digit?: number; except?: Record<string, string> }

export const STYLES: StyleDef[] = [
  { id: "sans-bold", label: "Sans bold", sample: "𝗔𝗮", upper: 0x1d5d4, lower: 0x1d5ee, digit: 0x1d7ec },
  { id: "sans-italic", label: "Sans italic", sample: "𝘈𝘢", upper: 0x1d608, lower: 0x1d622 },
  { id: "sans-bold-italic", label: "Sans bold italic", sample: "𝘼𝙖", upper: 0x1d63c, lower: 0x1d656 },
  { id: "serif-bold", label: "Serif bold", sample: "𝐀𝐚", upper: 0x1d400, lower: 0x1d41a, digit: 0x1d7ce },
  { id: "serif-italic", label: "Serif italic", sample: "𝐴𝑎", upper: 0x1d434, lower: 0x1d44e, except: { h: "ℎ" } },
  { id: "serif-bold-italic", label: "Serif bold italic", sample: "𝑨𝒂", upper: 0x1d468, lower: 0x1d482 },
  { id: "mono", label: "Monospace", sample: "𝙰𝚊", upper: 0x1d670, lower: 0x1d68a, digit: 0x1d7f6 },
];

function mapChar(ch: string, s: StyleDef): string {
  if (s.except?.[ch]) return s.except[ch];
  const c = ch.codePointAt(0)!;
  if (s.upper && c >= 65 && c <= 90) return String.fromCodePoint(s.upper + c - 65);
  if (s.lower && c >= 97 && c <= 122) return String.fromCodePoint(s.lower + c - 97);
  if (s.digit && c >= 48 && c <= 57) return String.fromCodePoint(s.digit + c - 48);
  return ch;
}

// Reverse lookup so "Plain" can undo any style (and re-styling starts from plain letters).
const REVERSE = new Map<string, string>();
for (const s of STYLES) {
  for (let i = 0; i < 26; i++) {
    for (const base of [65 + i, 97 + i]) { const ch = String.fromCharCode(base); REVERSE.set(mapChar(ch, s), ch); }
  }
  for (let d = 0; d < 10; d++) { const ch = String(d); const m = mapChar(ch, s); if (m !== ch) REVERSE.set(m, ch); }
}

export const toPlain = (t: string) => [...t].map((ch) => REVERSE.get(ch) ?? ch).join("");

export function applyStyle(text: string, id: string): string {
  const plain = toPlain(text.replace(/[̶̲]/g, ""));
  if (id === "plain") return plain;
  if (id === "underline") return [...plain].map((c) => (c.trim() ? c + "̲" : c)).join("");
  if (id === "strike") return [...plain].map((c) => (c.trim() ? c + "̶" : c)).join("");
  const s = STYLES.find((x) => x.id === id);
  return s ? [...plain].map((c) => mapChar(c, s)).join("") : text;
}
