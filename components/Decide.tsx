"use client";

import { useState } from "react";
import { REVIEW_IN, inDays, isDue, rankAnswers } from "@/lib/decide";
import { weight } from "@/lib/reason";
import { usePlan } from "@/lib/store";
import type { Decision, PlanNode } from "@/lib/types";

const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const OUTCOMES: [NonNullable<Decision["outcome"]>, string][] = [["good", "Well"], ["mixed", "So-so"], ["bad", "Badly"]];

/** On a question: write down what you decided and when to look back, then how it went. */
export function Decide({ q }: { q: PlanNode }) {
  const nodes = usePlan((s) => s.nodes);
  const edges = usePlan((s) => s.edges);
  const update = (decision: Decision | undefined) => usePlan.getState().updateNode(q.id, { decision });
  const [pick, setPick] = useState("");
  const [sure, setSure] = useState<number | null>(null);
  const [days, setDays] = useState(30);
  const d = q.decision;
  const options = rankAnswers(q, nodes, edges).map((r) => r.a);

  if (d) {
    return (
      <section aria-label="Decision" className="mt-3 rounded-sm border border-[var(--line)] p-2.5">
        <div className="flex items-center gap-2">
          <span className="bp-label">Decided</span>
          <button onClick={() => update(undefined)} className="bp-tool ml-auto px-1.5 py-0 text-[10px]">Clear</button>
        </div>
        <p className="text-[13px] text-[var(--ink)]">{d.pick}</p>
        <p className="bp-mono text-[10px] text-[var(--ink-faint)]">{day(d.at)} · {d.sure}% sure{d.review && !d.outcome ? ` · look back ${day(d.review)}` : ""}</p>
        <div className="bp-label mt-2">{isDue(d) ? "Time to look back: how did it go?" : "How did it go?"}</div>
        <div className="mt-1 grid grid-cols-3 gap-1">
          {OUTCOMES.map(([o, label]) => (
            <button key={o} aria-pressed={d.outcome === o} onClick={() => update({ ...d, outcome: d.outcome === o ? undefined : o })} className={`bp-btn px-1 text-[11px] ${d.outcome === o ? "border-[var(--spark)] text-[var(--spark)]" : ""}`}>
              {label}
            </button>
          ))}
        </div>
        {d.outcome && (
          <textarea
            aria-label="What did you learn?"
            value={d.learned ?? ""}
            onChange={(e) => update({ ...d, learned: e.target.value || undefined })}
            rows={2}
            placeholder="What did you learn? What did you miss?"
            className="bp-input mt-1.5 w-full text-[12px]"
          />
        )}
      </section>
    );
  }

  const chosen = options.find((o) => o.title === pick);
  const howSure = sure ?? (chosen ? Math.round(weight(chosen)) : 60);
  return (
    <details className="mt-3 rounded-sm border border-[var(--line)] p-2.5">
      <summary className="cursor-pointer text-[12px] text-[var(--ink)]">Made up your mind? Write it down</summary>
      <div className="mt-2 space-y-2">
        {options.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {options.map((o) => (
              <button key={o.id} aria-pressed={pick === o.title} onClick={() => setPick(o.title)} className={`bp-btn px-2 py-0.5 text-[11px] ${pick === o.title ? "border-[var(--spark)] text-[var(--spark)]" : ""}`}>{o.title}</button>
            ))}
          </div>
        )}
        <input value={pick} onChange={(e) => setPick(e.target.value)} aria-label="What did you decide?" placeholder="What did you decide?" className="bp-input w-full text-[12px]" />
        <label className="block text-[11px] text-[var(--ink-dim)]">
          How sure that&apos;s right: {howSure}%
          <input type="range" min={0} max={100} step={5} value={howSure} onChange={(e) => setSure(Number(e.target.value))} className="bp-range mt-1 w-full" />
        </label>
        <label className="flex items-center gap-2 text-[11px] text-[var(--ink-dim)]">
          Look back
          <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="bp-input ml-auto py-1 text-[11px]" style={{ width: 120 }}>
            {REVIEW_IN.map(([label, n]) => <option key={n} value={n}>{label}</option>)}
          </select>
        </label>
        <button disabled={!pick.trim()} onClick={() => update({ pick: pick.trim(), sure: howSure, at: Date.now(), review: inDays(days) })} className="bp-btn bp-btn-primary w-full text-[12px] disabled:opacity-40">
          Save decision
        </button>
      </div>
    </details>
  );
}
