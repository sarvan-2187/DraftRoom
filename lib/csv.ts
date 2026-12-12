import type { MetricRow } from "./types";

export function parseCsv(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const d = (first.match(/\t/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? "\t" : ",";
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === d) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const num = (s: string | undefined) => { const n = parseFloat((s ?? "").replace(/[, %]/g, "")); return isFinite(n) ? n : 0; };

/** Header names differ between exports, so columns are matched loosely by keyword. Returns null if no impressions column is found. */
export function rowsFromCsv(text: string): { rows: Omit<MetricRow, "id">[]; skipped: number } | null {
  const table = parseCsv(text);
  const h = table.findIndex((r) => r.some((c) => /impression/i.test(c)));
  if (h < 0) return null;
  const head = table[h].map((c) => c.trim());
  const col = (re: RegExp, not?: RegExp) => head.findIndex((c) => re.test(c) && !(not && not.test(c)));
  const ix = { imp: col(/impression/i), rea: col(/reaction|like/i), com: col(/comment/i), sha: col(/share|repost/i), url: col(/url|link/i), date: col(/date/i), text: col(/title|text|content|commentary/i, /url|link|date/i) };
  const out: Omit<MetricRow, "id">[] = []; let skipped = 0;
  for (const r of table.slice(h + 1)) {
    const impressions = num(r[ix.imp]);
    if (!impressions) { skipped++; continue; }
    const d = ix.date >= 0 ? new Date(r[ix.date]) : null;
    out.push({
      date: d && !isNaN(+d) ? d.toISOString() : "", url: ix.url >= 0 ? r[ix.url]?.trim() || undefined : undefined,
      text: ix.text >= 0 ? r[ix.text]?.trim() || undefined : undefined,
      impressions, reactions: ix.rea >= 0 ? num(r[ix.rea]) : 0, comments: ix.com >= 0 ? num(r[ix.com]) : 0, shares: ix.sha >= 0 ? num(r[ix.sha]) : 0, source: "import",
    });
  }
  return { rows: out, skipped };
}
