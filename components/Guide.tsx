"use client";

import { useState } from "react";
import type { Kind } from "@/lib/types";
import { Symbol } from "./NodeCard";

/**
 * Think it through: plain questions, one at a time, for a few common kinds of thinking.
 * The answers are written out as notes (the same notes "Write it out" reads), so you
 * see exactly what they turn into before anything lands on the sheet.
 */

type Answers = Record<string, string[]>;
interface Step {
  id: string;
  ask: string;
  hint?: string;
  placeholder?: string;
  /** Several answers, one at a time. */
  many?: boolean;
  optional?: boolean;
  /** A choice between earlier answers instead of typing. */
  choose?: string[];
  /** Tick any number of earlier answers. */
  pick?: string[];
  /** Extra button that answers and moves on (e.g. "That's the root cause"). */
  extra?: { label: string; value: string };
}
interface Script {
  id: string;
  title: string;
  blurb: string;
  icon: Kind;
  next: (a: Answers) => Step | null;
  notes: (a: Answers) => string;
}

const one = (a: Answers, id: string) => (a[id]?.[0] ?? "").trim();
const many = (a: Answers, id: string) => (a[id] ?? []).map((x) => x.trim()).filter(Boolean);
const q = (s: string) => (s.trim().endsWith("?") ? s.trim() : `${s.trim()}?`);
const quote = (s: string, n = 48) => `“${s.length > n ? `${s.slice(0, n)}…` : s}”`;

const SCRIPTS: Script[] = [
  {
    id: "decide",
    title: "Make a decision",
    blurb: "Options, what pulls you each way, and what you'd need to find out.",
    icon: "question",
    next: (a) => {
      if (!a.q) return { id: "q", ask: "What are you deciding?", placeholder: "Should I take the new job?" };
      if (!a.opts) return { id: "opts", ask: "What are the options?", hint: "One at a time — even ones you'd never pick.", placeholder: "Take it", many: true };
      const opts = many(a, "opts");
      for (let i = 0; i < opts.length; i++) {
        if (!a[`pro${i}`]) return { id: `pro${i}`, ask: `What makes ${quote(opts[i])} appealing?`, many: true, optional: true, placeholder: "Better pay" };
        if (!a[`con${i}`]) return { id: `con${i}`, ask: `Anything against ${quote(opts[i])}?`, many: true, optional: true, placeholder: "Longer commute" };
      }
      if (!a.unknown) return { id: "unknown", ask: "What would you need to find out before deciding?", many: true, optional: true, placeholder: "Can I work from home on Fridays?" };
      // Being sure of a reason isn't the same as it mattering: ask, so three small pluses can't bury one big minus.
      const cons = opts.flatMap((_, i) => many(a, `con${i}`));
      const reasons = [...new Set([...opts.flatMap((_, i) => many(a, `pro${i}`)), ...cons])];
      if (!a.big && reasons.length > 1) return { id: "big", ask: "Which of these will still matter to you in a year?", hint: "Tick the ones that matter a lot.", pick: reasons, optional: true };
      if (!a.stop && cons.length) return { id: "stop", ask: "Is any of these a dealbreaker?", hint: "One that rules the option out, whatever else is good about it.", pick: [...new Set(cons)], optional: true };
      if (!a.lean && opts.length > 1) return { id: "lean", ask: "Which way are you leaning right now?", choose: [...opts, "Not sure yet"] };
      return null;
    },
    notes: (a) => {
      const opts = many(a, "opts");
      const lean = one(a, "lean");
      const out = [q(one(a, "q"))];
      const mark = (r: string, con: boolean) => `${r.replace(/!+$/, "")}${con && many(a, "stop").includes(r) ? " !!" : many(a, "big").includes(r) ? " !" : ""}`;
      opts.forEach((o, i) => {
        const sure = lean && lean !== "Not sure yet" ? (lean === o ? " (65%)" : " (35%)") : "";
        out.push(`  ${o}${sure}`);
        many(a, `pro${i}`).forEach((p) => out.push(`    because ${mark(p, false)}`));
        many(a, `con${i}`).forEach((c) => out.push(`    but ${mark(c, true)}`));
      });
      many(a, "unknown").forEach((u) => out.push(`  ? ${u}`));
      return out.join("\n");
    },
  },
  {
    id: "why",
    title: "Find out why something goes wrong",
    blurb: "Ask why until you reach a cause worth fixing, check it, then fix that.",
    icon: "problem",
    next: (a) => {
      if (!a.p) return { id: "p", ask: "What's going wrong?", hint: "The symptom you can see.", placeholder: "I'm late for work most days" };
      const chain = [one(a, "p")];
      for (let i = 1; i <= 5; i++) {
        const id = `why${i}`;
        if (!a[id]) {
          return {
            id,
            ask: `Why does ${quote(chain[chain.length - 1])} happen?`,
            hint: i === 1 ? "The first answer is often a symptom too — you'll get to ask again." : i < 5 ? "Keep going until fixing it would stop the problem." : "Last one: this will be the root cause.",
            placeholder: i === 1 ? "I leave home late" : "",
            ...(i > 1 ? { extra: { label: `That's the root cause`, value: "\u0000root" } } : {}),
          };
        }
        if (one(a, id) === "\u0000root") break;
        chain.push(one(a, id));
      }
      const root = chain[chain.length - 1];
      if (!a.proof) return { id: "proof", ask: `What shows ${quote(root)} is really the cause?`, many: true, optional: true, placeholder: "Screen time says 70 minutes after midnight" };
      if (!a.fix) return { id: "fix", ask: `What would stop ${quote(root)}?`, many: true, placeholder: "Phone charges outside the bedroom" };
      const fix = many(a, "fix")[0];
      if (fix && !a.step) return { id: "step", ask: `What's the first step to put ${quote(fix)} in place?`, optional: true, placeholder: "Buy a charger for the hallway" };
      return null;
    },
    notes: (a) => {
      const chain: string[] = [];
      for (let i = 1; i <= 5; i++) {
        const w = one(a, `why${i}`);
        if (!w || w === "\u0000root") break;
        chain.push(w);
      }
      const out = [`problem: ${one(a, "p")}`];
      chain.forEach((c, i) => out.push(`${"  ".repeat(i + 1)}${i === chain.length - 1 ? "root" : "why"}: ${c}`));
      const pad = "  ".repeat(chain.length + 1);
      if (chain.length) {
        many(a, "proof").forEach((p) => out.push(`${pad}because ${p}`));
        many(a, "fix").forEach((f, i) => {
          out.push(`${pad}fix: ${f}`);
          if (i === 0 && one(a, "step")) out.push(`${pad}  todo: ${one(a, "step")}`);
        });
      }
      return out.join("\n");
    },
  },
  {
    id: "plan",
    title: "Plan something",
    blurb: "A goal, why it matters, small steps, and what could get in the way.",
    icon: "goal",
    next: (a) => {
      if (!a.goal) return { id: "goal", ask: "What do you want to achieve?", placeholder: "Run 5k by March" };
      if (!a.why) return { id: "why", ask: "Why does it matter to you?", hint: "When motivation dips, this is what keeps you going.", optional: true, placeholder: "I want more energy" };
      if (!a.steps) return { id: "steps", ask: "What are the steps? Smallest first.", hint: "Each one under 30 minutes if you can.", many: true, placeholder: "Buy running shoes" };
      if (!a.risks) return { id: "risks", ask: "What could stop you?", many: true, optional: true, placeholder: "My knee starts hurting" };
      const risks = many(a, "risks");
      for (let i = 0; i < risks.length; i++) {
        if (!a[`counter${i}`]) return { id: `counter${i}`, ask: `If ${quote(risks[i])} happens, what will you do?`, optional: true, placeholder: "Switch to cycling for a week" };
      }
      return null;
    },
    notes: (a) => {
      const out = [`goal: ${one(a, "goal")}`];
      if (one(a, "why")) out.push(`  because ${one(a, "why")}`);
      many(a, "steps").forEach((s) => out.push(`  todo: ${s}`));
      many(a, "risks").forEach((r, i) => {
        out.push(`  risk: ${r}`);
        if (one(a, `counter${i}`)) out.push(`    todo: ${one(a, `counter${i}`)}`);
      });
      return out.join("\n");
    },
  },
  {
    id: "true",
    title: "Check if something is true",
    blurb: "What you believe, what backs it up, what doesn't, and how sure you are.",
    icon: "claim",
    next: (a) => {
      if (!a.claim) return { id: "claim", ask: "What do you believe — or wonder whether it's true?", placeholder: "Remote work makes me less productive" };
      if (!a.for) return { id: "for", ask: "What supports it?", hint: "Things you saw, read or measured.", many: true, optional: true, placeholder: "I finished less last month" };
      if (!a.against) return { id: "against", ask: "What cuts against it?", many: true, optional: true, placeholder: "That month I was ill for a week" };
      if (!a.sure) return { id: "sure", ask: "How sure are you, from 0 to 100?", placeholder: "60", optional: true };
      return null;
    },
    notes: (a) => {
      const sure = Number(one(a, "sure"));
      const out = [`claim: ${one(a, "claim")}${Number.isFinite(sure) && one(a, "sure") ? ` (${Math.max(0, Math.min(100, Math.round(sure)))}%)` : ""}`];
      many(a, "for").forEach((f) => out.push(`  because ${f}`));
      many(a, "against").forEach((x) => out.push(`  but ${x}`));
      return out.join("\n");
    },
  },
  {
    id: "dump",
    title: "Just get it out of my head",
    blurb: "Anything on your mind, one thing at a time. Sort it later.",
    icon: "thought",
    next: (a) => (a.all ? null : { id: "all", ask: "What's on your mind?", hint: "One thing at a time; half-formed is fine.", many: true, placeholder: "I keep putting off the tax forms" }),
    notes: (a) => many(a, "all").join("\n"),
  },
];

export function Guide({ onClose, onDone }: { onClose: () => void; onDone: (notes: string) => void }) {
  const [script, setScript] = useState<Script | null>(null);
  const [answers, setAnswers] = useState<Answers>({});
  const [history, setHistory] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [list, setList] = useState<string[]>([]);
  const step = script?.next(answers) ?? null;

  const commit = (values: string[]) => {
    if (!script || !step) return;
    const next = { ...answers, [step.id]: values };
    setAnswers(next);
    setHistory((h) => [...h, step.id]);
    setDraft("");
    setList([]);
    if (!script.next(next)) onDone(script.notes(next));
  };
  const back = () => {
    const last = history[history.length - 1];
    if (!last) return setScript(null);
    setAnswers((a) => {
      const copy = { ...a };
      delete copy[last];
      return copy;
    });
    setHistory((h) => h.slice(0, -1));
    setDraft("");
    setList([]);
  };

  const submit = () => {
    if (!step) return;
    const t = draft.trim();
    if (step.pick) return commit(list);
    if (step.many) {
      if (t) {
        setList((l) => [...l, t]);
        setDraft("");
      } else if (list.length || step.optional) commit(list);
      return;
    }
    if (t || step.optional) commit(t ? [t] : []);
  };

  return (
    <div role="dialog" aria-label="Think it through" className="bp-panel pointer-events-auto max-h-[calc(100dvh-200px)] w-[min(560px,calc(100vw-32px))] overflow-y-auto max-md:max-h-full max-md:w-full">
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-[var(--line)] bg-[var(--panel)] px-4 py-2.5">
        <span className="bp-mono text-[10px] uppercase tracking-[0.22em] text-[var(--ink-dim)]">{script ? script.title : "Think it through"}</span>
        <button onClick={onClose} className="bp-mono ml-auto text-[11px] text-[var(--ink-dim)] hover:text-[var(--ink)]">close ✕</button>
      </div>

      {!script ? (
        <div className="p-4">
          <p className="text-[12px] leading-relaxed text-[var(--ink-dim)]">
            Answer a few plain questions; your answers become cards, already sorted and linked. You&apos;ll see them as notes before
            anything is added.
          </p>
          <ul className="mt-3 space-y-1.5">
            {SCRIPTS.map((s) => (
              <li key={s.id}>
                <button
                  onClick={() => setScript(s)}
                  className="flex w-full items-start gap-3 rounded-sm border border-[var(--line)] px-3 py-2.5 text-left hover:border-[var(--ink-dim)] hover:bg-[var(--hover)]"
                >
                  <span className={`bp-${s.icon} bp-accent mt-0.5`}><Symbol kind={s.icon} size={15} /></span>
                  <span>
                    <span className="block text-[13px] font-medium text-[var(--ink)]">{s.title}</span>
                    <span className="block text-[11px] leading-relaxed text-[var(--ink-dim)]">{s.blurb}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : step ? (
        <form
          className="p-4"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <p className="text-[15px] font-medium leading-snug text-[var(--ink)]">{step.ask}</p>
          {step.hint && <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-faint)]">{step.hint}</p>}

          {step.choose ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {step.choose.map((c) => (
                <button key={c} type="button" onClick={() => commit([c])} className="bp-btn text-[12px]">{c}</button>
              ))}
            </div>
          ) : step.pick ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {step.pick.map((c) => {
                const on = list.includes(c);
                return (
                  <button key={c} type="button" aria-pressed={on} onClick={() => setList((l) => (on ? l.filter((x) => x !== c) : [...l, c]))} className={`bp-btn text-[12px] ${on ? "border-[var(--spark)] text-[var(--spark)]" : ""}`}>
                    {on ? "✓ " : ""}{c}
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              {list.length > 0 && (
                <ul className="mt-3 space-y-1">
                  {list.map((x, i) => (
                    <li key={i} className="flex items-center gap-2 rounded-sm border border-[var(--line)] px-2 py-1 text-[12px] text-[var(--ink)]">
                      <span className="flex-1">{x}</span>
                      <button type="button" aria-label={`Remove “${x}”`} onClick={() => setList((l) => l.filter((_, j) => j !== i))} className="text-[var(--ink-faint)] hover:text-[var(--warn)]">✕</button>
                    </li>
                  ))}
                </ul>
              )}
              <input
                key={step.id}
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder={step.placeholder ? `e.g. ${step.placeholder}` : ""}
                aria-label={step.ask}
                inputMode={step.id === "sure" ? "numeric" : undefined}
                className="bp-input mt-3 w-full px-3 py-2 text-[14px]"
              />
              {step.many && (
                <p className="bp-mono mt-1 text-[10px] text-[var(--ink-faint)]">
                  Enter adds it{list.length ? " · Enter on an empty line moves on" : ""}
                </p>
              )}
            </>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" onClick={back} className="bp-tool text-[12px]">← Back</button>
            {step.extra && (
              <button type="button" onClick={() => commit([step.extra!.value])} className="bp-btn text-[12px]">{step.extra.label}</button>
            )}
            {!step.choose && (
              <span className="ml-auto flex gap-2">
                {step.optional && !step.pick && !draft.trim() && !list.length && (
                  <button type="button" onClick={() => commit([])} className="bp-btn text-[12px]">Skip</button>
                )}
                {step.many ? (
                  <>
                    {draft.trim() && <button type="submit" className="bp-btn text-[12px]">Add</button>}
                    {(list.length > 0 || draft.trim()) && (
                      <button type="button" onClick={() => commit([...list, ...(draft.trim() ? [draft.trim()] : [])])} className="bp-btn bp-btn-primary text-[12px]">
                        Next →
                      </button>
                    )}
                  </>
                ) : (
                  <button type="submit" disabled={!draft.trim() && !step.optional} className="bp-btn bp-btn-primary text-[12px] disabled:opacity-40">
                    {step.pick && !list.length ? "None of them →" : "Next →"}
                  </button>
                )}
              </span>
            )}
          </div>
        </form>
      ) : null}
    </div>
  );
}
