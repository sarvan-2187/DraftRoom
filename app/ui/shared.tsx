"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "content-type": "application/json" } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  return data as T;
}

/** Canva has no public prompt-to-design API for end users, so we open its template search and copy the prompt. */
export function CanvaButton({ query, prompt, say }: { query: string; prompt?: string; say: (m: string) => void }) {
  return (
    <button className="btn" onClick={() => {
      if (prompt) navigator.clipboard?.writeText(prompt).then(() => say("Prompt copied. Paste it into Canva's Magic Design."), () => {});
      window.open(`https://www.canva.com/templates/?query=${encodeURIComponent(query)}`, "_blank", "noopener");
    }}>Open in Canva</button>
  );
}

export interface MediaState { status: "idle" | "starting" | "processing" | "succeeded" | "failed"; output?: string; error?: string }

/** Start a generation job and poll until it finishes. */
export function useMedia(kind: "image" | "video") {
  const [s, setS] = useState<MediaState>({ status: "idle" });
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const run = useCallback(async (prompt: string, aspect?: string) => {
    setS({ status: "starting" });
    try {
      const { id } = await api<{ id: string }>("/api/studio/media", { method: "POST", body: JSON.stringify({ kind, prompt, aspect }) });
      const deadline = Date.now() + 12 * 60_000;
      while (alive.current && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, kind === "video" ? 5000 : 2000));
        const p = await api<{ status: string; output?: string; error?: string }>(`/api/studio/media/${id}`);
        if (p.status === "succeeded" && p.output) { setS({ status: "succeeded", output: p.output }); return; }
        if (p.status === "failed" || p.status === "canceled") { setS({ status: "failed", error: p.error || "Generation failed." }); return; }
        setS({ status: "processing" });
      }
      if (alive.current) setS({ status: "failed", error: "Timed out waiting for the model." });
    } catch (e) { setS({ status: "failed", error: (e as Error).message }); }
  }, [kind]);
  return { ...s, run, busy: s.status === "starting" || s.status === "processing" };
}

export const uid = () => crypto.randomUUID();

/** A small JSON list persisted via /api/data/[name] (whole-list replace; single-user tool). */
export function useCollection<T>(name: string) {
  const [items, setItems] = useState<T[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    api<{ items: T[] }>(`/api/data/${name}`).then((r) => setItems(r.items)).catch(() => {}).finally(() => setLoading(false));
  }, [name]);
  const save = useCallback(async (next: T[]) => {
    const prev = items; setItems(next);
    try { await api(`/api/data/${name}`, { method: "PUT", body: JSON.stringify({ items: next }) }); }
    catch (e) { setItems(prev); throw e; }
  }, [name, items]);
  return { items, loading, save };
}

export async function addToCollection<T>(name: string, item: T) {
  const r = await api<{ items: T[] }>(`/api/data/${name}`);
  await api(`/api/data/${name}`, { method: "PUT", body: JSON.stringify({ items: [item, ...r.items] }) });
}

export const copy = (t: string, say: (m: string) => void, msg = "Copied") =>
  navigator.clipboard?.writeText(t).then(() => say(msg), () => say("Copy failed"));
