// TypeScript port of the five-check panel from li-human/detect.py (MIT, Jake Schincariol), using its slop.json lexicon.
// Local heuristics only. It is NOT GPTZero/Originality/etc. and cannot promise their verdict.
import lex from "./slop.json";

type Entry = { find: string; replace?: string; family?: string };
const clamp = (n: number) => Math.max(0, Math.min(100, n));
const scale = (v: number, human: number, machine: number) => (human === machine ? 50 : clamp(((v - machine) / (human - machine)) * 100));
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const pstdev = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };

const words = (t: string) => t.match(/[A-Za-z']+/g) ?? [];
const sentences = (t: string) => (t.match(/[^.!?\n]+[.!?]*/g) ?? []).map((s) => s.trim()).filter((s) => s.split(/\s+/).length > 2);
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface Check { name: string; score: number; detail: string }
export interface Report { score: number; verdict: "PASS" | "REVIEW" | "FLAGGED"; checks: Check[]; stock: string[]; tells: { name: string; fix: string }[] }

export function scoreText(text: string): Report {
  const w = words(text), per100 = w.length ? 100 / w.length : 0;
  const checks: Check[] = [];

  const lens = sentences(text).map((s) => s.split(/\s+/).length);
  if (lens.length < 4) checks.push({ name: "Rhythm", score: 50, detail: "too short to judge" });
  else { const cv = pstdev(lens) / mean(lens); checks.push({ name: "Rhythm", score: scale(cv, 0.7, 0.22), detail: `sentence-length variation ${cv.toFixed(2)} (want 0.55+)` }); }

  if (w.length < 25) checks.push({ name: "Specificity", score: 50, detail: "too short to judge" });
  else {
    const proper = new Set(text.match(/(?<![.!?]\s)(?<!^)\b[A-Z][a-z]{2,}\b/gm) ?? []);
    const hits = (text.match(/\b\d[\d,.]*%?\b|\$\d/g) ?? []).length + proper.size;
    checks.push({ name: "Specificity", score: scale(hits * per100, 6, 0.5), detail: `${hits} numbers/names (want ~4 per 100 words)` });
  }

  const stock: string[] = []; let stockHits = 0;
  for (const e of [...(lex.words as Entry[]), ...(lex.phrases as Entry[])]) {
    const n = (text.match(new RegExp("\\b" + esc(e.find).replace(/\\? /g, "\\s+") + "\\b", "gi")) ?? []).length;
    if (n) { stockHits += n; stock.push(e.find); }
  }
  checks.push({ name: "Stock words", score: w.length ? scale(stockHits * per100, 0, 4) : 50, detail: `${stockHits} stock terms` });

  const invisible = (text.match(/\p{Cf}/gu) ?? []).length, em = (text.match(/—/g) ?? []).length;
  const curly = (text.match(/[‘’“”]/g) ?? []).length, ell = (text.match(/…/g) ?? []).length;
  const total = invisible * 4 + em * 2 + curly + ell;
  checks.push({ name: "Typography", score: scale((total * 1000) / Math.max(text.length, 1), 0, 12), detail: `${invisible} invisible, ${em} em dash, ${curly} curly quote` });

  const tells: Report["tells"] = [];
  for (const s of lex.structures as { id: string; regex: string; name: string; fix: string }[]) {
    try { if (new RegExp(s.regex.replace(/^\(\?i\)/, ""), s.regex.startsWith("(?i)") ? "im" : "m").test(text)) tells.push({ name: s.name, fix: s.fix }); } catch { /* skip inexpressible pattern */ }
  }
  if (w.length < 25) checks.push({ name: "Voice", score: 50, detail: "too short to judge" });
  else {
    const contractions = (text.match(/\b\w+'(?:s|t|re|ve|ll|d|m)\b/gi) ?? []).length * per100;
    const person = (text.match(/\b(i|me|my|mine|we|us|our|you|your)\b/gi) ?? []).length * per100;
    const score = scale(contractions, 3, 0) * 0.35 + scale(person, 8, 1) * 0.35 + clamp(100 - tells.length * 22) * 0.3;
    checks.push({ name: "Voice", score: clamp(score), detail: `${contractions.toFixed(1)} contractions, ${tells.length} structural tell(s)` });
  }

  const scores = checks.map((c) => c.score);
  const score = mean(scores) * 0.6 + Math.min(...scores) * 0.4;
  const verdict = score >= 70 && Math.min(...scores) >= 55 ? "PASS" : score >= 50 ? "REVIEW" : "FLAGGED";
  return { score, verdict, checks, stock, tells };
}

/** Safe, meaning-preserving cleanup only: invisible characters and machine-looking punctuation. */
export function cleanTypography(text: string): string {
  let t = text.replace(/[​-‍⁠﻿­]/g, "").replace(/[   ]/g, " ");
  for (const m of lex.typographic as { from: string; to: string }[]) t = t.split(m.from).join(m.to);
  return t.replace(/ {2,}/g, " ");
}
