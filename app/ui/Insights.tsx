"use client";
import { useMemo, useRef, useState } from "react";
import { api, uid, useCollection } from "./shared";
import { rowsFromCsv } from "@/lib/csv";
import type { MetricRow, Post } from "@/lib/types";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const rate = (r: MetricRow) => (r.impressions ? ((r.reactions + r.comments + r.shares) / r.impressions) * 100 : 0);

export default function Insights({ posts, say }: { posts: Post[]; say: (m: string) => void }) {
  const { items, loading, save } = useCollection<MetricRow>("metrics");
  const [report, setReport] = useState(""); const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  // Published posts with no metrics yet appear as editable zero rows.
  const rows = useMemo(() => {
    const have = new Set(items.map((r) => r.postId).filter(Boolean));
    const virtual = posts.filter((p) => p.status === "published" && !have.has(p.id)).map((p): MetricRow => ({
      id: `v-${p.id}`, postId: p.id, date: p.publishedAt ?? p.scheduledAt ?? "", url: p.url, text: p.text, impressions: 0, reactions: 0, comments: 0, shares: 0, source: "app" }));
    return [...items.map((r) => (r.postId && !r.text ? { ...r, text: posts.find((p) => p.id === r.postId)?.text } : r)), ...virtual]
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }, [items, posts]);
  const measured = rows.filter((r) => r.impressions > 0);
  const total = measured.reduce((s, r) => s + r.impressions, 0);
  const eng = measured.reduce((s, r) => s + r.reactions + r.comments + r.shares, 0);
  const maxImp = Math.max(1, ...measured.map((r) => r.impressions));

  const byDay = useMemo(() => {
    const acc = DAYS.map(() => ({ n: 0, imp: 0 }));
    for (const r of measured) { if (!r.date) continue; const i = (new Date(r.date).getDay() + 6) % 7; acc[i].n++; acc[i].imp += r.impressions; }
    return acc.map((a) => ({ ...a, avg: a.n ? a.imp / a.n : 0 }));
  }, [measured]);
  const maxDay = Math.max(1, ...byDay.map((d) => d.avg));

  const guard = (fn: () => Promise<unknown>) => fn().catch((e: Error) => say(e.message));
  function edit(r: MetricRow, patch: Partial<MetricRow>) {
    const next = { ...r, ...patch, id: r.id.startsWith("v-") ? uid() : r.id };
    guard(() => save(r.id.startsWith("v-") ? [next, ...items] : items.map((x) => (x.id === r.id ? next : x))));
  }
  function importCsv(text: string) {
    const parsed = rowsFromCsv(text);
    if (!parsed || parsed.rows.length === 0) { say("No impressions column found. Export the content table as CSV with headers."); return; }
    const added = parsed.rows.map((r): MetricRow => {
      const post = r.url ? posts.find((p) => p.urn && r.url!.includes(p.urn.split(":").pop()!)) : undefined;
      return { ...r, id: uid(), postId: post?.id, text: r.text ?? post?.text };
    });
    guard(async () => { await save([...added, ...items]); say(`Imported ${added.length} rows${parsed.skipped ? `, skipped ${parsed.skipped} without impressions` : ""}`); });
  }
  async function audit() {
    setBusy(true);
    try {
      const r = await api<{ report: string }>("/api/ai/audit", { method: "POST", body: JSON.stringify({ rows: measured.slice(0, 40) }) });
      setReport(r.report);
    } catch (e) { say((e as Error).message); }
    setBusy(false);
  }
  const num = (r: MetricRow, k: "impressions" | "reactions" | "comments" | "shares") => (
    <input type="number" min={0} aria-label={k} className="input num" defaultValue={r[k] || ""} key={r.id + k + r[k]} onBlur={(e) => { const v = Math.max(0, +e.target.value || 0); if (v !== r[k]) edit(r, { [k]: v }); }} />);

  return (<>
    <h1>Insights</h1>
    <p className="lede">LinkedIn doesn&apos;t let apps read your post stats, so you bring the numbers: import its analytics export as CSV, or type them in.</p>
    <div className="row" style={{ marginBottom: 20 }}>
      <input ref={file} type="file" accept=".csv,.tsv,text/csv" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) importCsv(await f.text()); e.target.value = ""; }} />
      <button className="btn primary" onClick={() => file.current?.click()}>Import CSV</button>
      <button className="btn" onClick={() => guard(() => save([{ id: uid(), date: new Date().toISOString(), impressions: 0, reactions: 0, comments: 0, shares: 0, source: "manual" }, ...items]))}>Add a row</button>
      <button className="btn" disabled={busy || measured.length < 3} onClick={audit}>{busy ? "Analysing…" : "Post-mortem with Claude"}</button>
    </div>
    <div className="stats">
      <div className="card"><span className="meta">Posts measured</span><b className="big">{measured.length}</b></div>
      <div className="card"><span className="meta">Impressions</span><b className="big">{total.toLocaleString()}</b></div>
      <div className="card"><span className="meta">Engagement rate</span><b className="big">{total ? ((eng / total) * 100).toFixed(1) : "0"}%</b></div>
    </div>
    {measured.length > 0 && measured.length < 10 && <p className="lede">With under 10 posts, treat every pattern below as a hint, not a finding.</p>}
    {report && <div className="card" style={{ margin: "16px 0", whiteSpace: "pre-wrap", fontSize: 14, lineHeight: 1.55 }}>{report}</div>}
    {measured.length > 0 && (<div className="studio-grid" style={{ margin: "24px 0" }}>
      <div><b>Impressions per post</b><div className="bars" role="img" aria-label="Impressions per post">{measured.slice(0, 20).reverse().map((r) => (
        <div key={r.id} className="bar" title={`${r.impressions.toLocaleString()} impressions`} style={{ height: `${(r.impressions / maxImp) * 100}%` }} />))}</div></div>
      <div><b>Average impressions by weekday</b><div className="wk">{byDay.map((d, i) => (
        <div key={i} className="wk-c"><div className="wk-b" style={{ height: `${(d.avg / maxDay) * 100}%` }} title={`${d.n} posts`} /><span>{DAYS[i]}</span></div>))}</div></div>
    </div>)}
    {loading ? <p className="lede">Loading…</p> : rows.length === 0 ? <div className="empty">No data yet. Import a CSV or publish a post.</div> : (
      <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Date</th><th>Post</th><th>Impr.</th><th>React.</th><th>Comm.</th><th>Shares</th><th>Rate</th><th /></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}><td>{r.date ? new Date(r.date).toLocaleDateString() : "—"}</td>
            <td className="snip">{r.url ? <a href={r.url} target="_blank" rel="noreferrer">{(r.text ?? r.url).slice(0, 60)}</a> : (r.text ?? "").slice(0, 60) || "—"}</td>
            <td>{num(r, "impressions")}</td><td>{num(r, "reactions")}</td><td>{num(r, "comments")}</td><td>{num(r, "shares")}</td>
            <td className="mono">{r.impressions ? `${rate(r).toFixed(1)}%` : "—"}</td>
            <td>{!r.id.startsWith("v-") && <button className="btn danger" aria-label="Delete row" onClick={() => guard(() => save(items.filter((x) => x.id !== r.id)))}>×</button>}</td></tr>))}</tbody></table></div>)}
  </>);
}
