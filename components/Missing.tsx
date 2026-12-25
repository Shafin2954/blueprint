"use client";

import { useEffect, useRef, useState } from "react";
import { useHasKey, whatsMissing, type Missing as Point } from "@/lib/ai";
import { checkpoint } from "@/lib/history";
import { usePlan } from "@/lib/store";
import type { PlanNode } from "@/lib/types";
import { AiSetup } from "./AiSetup";

/** "What am I missing?": the AI asks, you answer. It only ever comes back with questions. */
export function Missing({ Ref }: { Ref: (p: { n: PlanNode }) => React.ReactNode }) {
  const nodes = usePlan((s) => s.nodes);
  const hasKey = useHasKey();
  const [setup, setSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [points, setPoints] = useState<Point[] | null>(null);
  const ctl = useRef<AbortController | null>(null);
  useEffect(() => () => ctl.current?.abort(), []);

  const ask = async () => {
    const c = new AbortController();
    ctl.current = c;
    setBusy(true);
    setError("");
    try {
      const s = usePlan.getState();
      setPoints(await whatsMissing(s.project, s.nodes, s.edges, c.signal));
    } catch (e) {
      if (!c.signal.aborted) setError((e as Error).message);
    } finally {
      if (!c.signal.aborted) setBusy(false);
    }
  };
  const byRef = (ref: string) => Object.values(nodes).find((n) => n.ref.toUpperCase() === ref.toUpperCase());
  const drop = (p: Point) => setPoints((ps) => ps && ps.filter((x) => x !== p));
  const add = (p: Point) => {
    const s = usePlan.getState();
    const about = p.refs.map(byRef).find((n) => n && n.kind !== "text");
    checkpoint();
    const id = (about && s.addInto("question", p.question, about.id, "feeds")) || s.addCardNear("question", p.question);
    checkpoint();
    drop(p);
    s.clearFresh();
    s.focus(id, window.innerWidth, window.innerHeight);
  };

  return (
    <div className="mt-3 border-t border-[var(--line)] px-2 pt-3">
      <button
        disabled={busy}
        onClick={() => (hasKey ? void ask() : setSetup((v) => !v))}
        className="bp-btn w-full text-[12px] disabled:opacity-40"
        title="Sends this sheet's cards (not pictures) to the AI, with your own key. It answers only with questions."
      >
        {busy ? "Reading your sheet…" : points ? "Ask again (AI)" : "What am I missing? (AI)"}
      </button>
      {setup && !hasKey && <AiSetup sends="this sheet's cards and links (not pictures)" onDone={() => { setSetup(false); void ask(); }} />}
      {error && <p role="alert" className="mt-1.5 text-[11px] text-[var(--warn)]">{error} {hasKey && <AiSetup.Forget />}</p>}
      {points && !busy && (
        points.length ? (
          <ul aria-label="Questions from the AI" className="mt-2 space-y-1.5">
            {points.map((p) => (
              <li key={p.question} className="rounded-sm border border-[var(--line)] px-2.5 py-2">
                <p className="text-[12px] leading-snug text-[var(--ink)]">{p.question}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1">
                  {p.refs.slice(0, 4).map((r) => { const n = byRef(r); return n && <Ref key={r} n={n} />; })}
                  <span className="ml-auto flex gap-1">
                    <button onClick={() => drop(p)} className="bp-tool px-2 py-0.5 text-[11px]">Skip</button>
                    <button onClick={() => add(p)} className="bp-btn px-2 py-0.5 text-[11px]">Add question</button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-[11px] text-[var(--ink-faint)]">Nothing more to ask right now.</p>
      )}
    </div>
  );
}
