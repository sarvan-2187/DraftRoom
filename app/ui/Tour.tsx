"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api } from "./shared";

export type StepKey = "engine" | "voice" | "draft" | "schedule" | "linkedin";
export interface TourState { dismissed: boolean; steps: Record<StepKey, boolean> }

/** view = the screen the step happens on; also the nav button the coachmark points at. */
export const STEPS: { key: StepKey; view: string; title: string; body: string }[] = [
  { key: "engine", view: "setup", title: "Pick how Draftroom writes", body: "Choose an AI engine: an API key, or a CLI you already use (Claude, Codex, Copilot and others). Press Test to check it." },
  { key: "voice", view: "voice", title: "Paste three of your posts", body: "Drafts copy your rhythm and words from these. Use real posts; three is enough to start." },
  { key: "draft", view: "compose", title: "Draft your first post", body: "Type a rough idea and press Draft. You edit everything before it goes anywhere." },
  { key: "schedule", view: "compose", title: "Give it a time and approve it", body: "Nothing posts until you approve the exact text and time. Drafts wait in the Queue." },
  { key: "linkedin", view: "setup", title: "Connect LinkedIn", body: "Only needed to publish from the app. Setup shows what to set. Skip it to stay draft-only." },
];

export function useTourState(deps: unknown[] = []) {
  const [t, setT] = useState<TourState | null>(null);
  const load = useCallback(() => { api<TourState>("/api/tour").then(setT).catch(() => setT(null)); }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, [load, ...deps]);
  return { t, load };
}

export const setDismissed = (dismissed: boolean) => api("/api/tour", { method: "POST", body: JSON.stringify({ dismissed }) });

/**
 * A coachmark beside the nav item for the next unfinished step. Steps tick off from real data
 * (engine resolves, three voice samples, a post exists...), never from clicking "Next".
 */
export default function Tour({ view, ping, go, onStep }: { view: string; ping: number; go: (v: string) => void; onStep: (v: string | null) => void }) {
  // Progress is re-read on navigation and after each app action (ping), not on a timer: on Vercel every read is a GitHub API call.
  const { t } = useTourState([view, ping]);
  const [skipped, setSkipped] = useState<StepKey[]>([]);
  const [hidden, setHidden] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const goBtn = useRef<HTMLButtonElement>(null);

  const i = t ? STEPS.findIndex((s) => !t.steps[s.key] && !skipped.includes(s.key)) : -1;
  const step = i >= 0 ? STEPS[i] : null;
  const show = !!t && !t.dismissed && !hidden && !!step;

  const dismiss = useCallback(() => { setHidden(true); setDismissed(true).catch(() => {}); }, []);

  useEffect(() => { onStep(show && step ? step.view : null); }, [show, step, onStep]);
  useEffect(() => { if (show) goBtn.current?.focus({ preventScroll: true }); }, [show, step?.key]);
  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") dismiss(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [show, dismiss]);
  // Every step done or skipped: the tour is over, don't bring it back on the next launch.
  useEffect(() => { if (t && !t.dismissed && !hidden && !step) setDismissed(true).catch(() => {}); }, [t, hidden, step]);

  useLayoutEffect(() => {
    if (!show || !step) return;
    const place = () => {
      const el = document.querySelector<HTMLElement>(`[data-tour="${step.view}"]`);
      document.querySelectorAll(".nav.tour-on").forEach((n) => n.classList.remove("tour-on"));
      if (!el) { setPos(null); return; }
      el.classList.add("tour-on");
      const r = el.getBoundingClientRect();
      setPos({ top: Math.max(12, Math.min(r.top - 8, window.innerHeight - 220)), left: r.right + 14 });
    };
    place();
    window.addEventListener("resize", place);
    return () => { window.removeEventListener("resize", place); document.querySelectorAll(".nav.tour-on").forEach((n) => n.classList.remove("tour-on")); };
  }, [show, step]);

  if (!show || !step) return null;
  // Once you're on the step's screen, the coachmark docks at the bottom so it never covers the form you're filling in.
  const here = view === step.view;
  return (
    <div className={`coach${here || !pos ? " docked" : ""}`} role="dialog" aria-label="Getting started" style={here || !pos ? undefined : { top: pos.top, left: pos.left }}>
      <span className="n">Step {i + 1} of {STEPS.length}</span>
      <b>{step.title}</b>
      <p>{step.body}</p>
      <div className="row">
        <button type="button" className="btn" onClick={dismiss}>Hide tour</button>
        <span className="row" style={{ gap: 6 }}>
          <button type="button" className="btn" onClick={() => setSkipped((s) => [...s, step.key])}>Skip step</button>
          {!here && <button ref={goBtn} type="button" className="btn go" onClick={() => go(step.view)}>Take me there</button>}
        </span>
      </div>
    </div>
  );
}
