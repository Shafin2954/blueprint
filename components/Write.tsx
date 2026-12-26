"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePlan } from "@/lib/store";
import { NOTE_WORDS, parseNotes } from "@/lib/notes";
import { applyNotes } from "@/lib/applyNotes";
import { applySort, recall, remember, type Remembered, type SortedItem } from "@/lib/aiSort";
import { sortNotes, useHasKey } from "@/lib/ai";
import { sortOnDevice, useSorter } from "@/lib/sorter";
import { AiSetup } from "./AiSetup";
import { SortSetup } from "./SortSetup";
import { CAUSAL, KIND_META, STRENGTH, type Kind } from "@/lib/types";
import { KindOptions } from "./KindOptions";
import { Symbol } from "./NodeCard";

const draftKey = (sheet: string) => `blueprint-write-draft:${sheet}`;

const EXAMPLE = `Should I move to Berlin?
  Move (60%)
    because rent is cheaper
    but deposits are huge
  Stay
    because my friends are here
  ? can I keep my job remotely
todo: ask my boss on Monday`;

const GLYPH: Record<string, { g: string; cls: string; say: string }> = {
  "supports-up": { g: "+", cls: "text-[var(--sup)]", say: "for" },
  "contradicts-up": { g: "−", cls: "text-[var(--warn)]", say: "against" },
  "feeds-up": { g: "→", cls: "text-[var(--ink-faint)]", say: "leads to" },
  "supports-down": { g: "⇒", cls: "text-[var(--spark)]", say: "so" },
};

/**
 * Write first, sort later. Type the way you think — sentences, indented under what they're
 * about — and see what each line will become. Nothing lands on the sheet until "Add".
 */
export function Write({ onClose, initial }: { onClose: () => void; initial?: string }) {
  const sheetId = usePlan((s) => s.sheetId);
  const nodes = usePlan((s) => s.nodes);
  const [text, setText] = useState(() => {
    let saved = "";
    try {
      saved = localStorage.getItem(draftKey(usePlan.getState().sheetId)) ?? "";
    } catch {}
    return initial ? `${saved.trim() ? `${saved.trimEnd()}\n` : ""}${initial}` : saved;
  });
  const [overrides, setOverrides] = useState<Record<string, Kind>>({});
  const area = useRef<HTMLTextAreaElement>(null);

  // Keep the draft (per sheet), so closing the panel never loses what you wrote.
  useEffect(() => {
    try {
      if (text.trim()) localStorage.setItem(draftKey(sheetId), text);
      else localStorage.removeItem(draftKey(sheetId));
    } catch {}
  }, [text, sheetId]);

  const existing = useMemo(() => Object.fromEntries(Object.values(nodes).map((n) => [n.ref.toUpperCase(), n.kind])), [nodes]);
  const lines = useMemo(() => text.split("\n"), [text]);
  // What the AI suggested for each line (by its words, so editing one line keeps the rest).
  const [sorted, setSorted] = useState<Remembered | null>(null);
  const parsed = useMemo(() => parseNotes(text, overrides, existing), [text, overrides, existing]);
  const items: SortedItem[] = useMemo(
    () => (sorted ? applySort(parsed, recall(sorted, parsed.map((it) => lines[it.line].trim()))) : parsed),
    [parsed, sorted, lines],
  );
  const hasKey = useHasKey();
  const onDevice = useSorter().chosen;
  const via = onDevice ? "device" : hasKey ? "online" : null;
  const [setup, setSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [skipped, setSkipped] = useState(0);
  const asking = useRef<AbortController | null>(null);
  useEffect(() => () => asking.current?.abort(), []);

  const sort = async (how: "device" | "online") => {
    setSetup(false);
    const sent = parsed.map((it) => lines[it.line].trim());
    const ctl = new AbortController();
    asking.current = ctl;
    setBusy(true);
    setError("");
    setSkipped(0);
    try {
      if (how === "device") {
        const out = await sortOnDevice(parsed);
        if (ctl.signal.aborted) return;
        setSorted(remember(out.sorted, sent));
        setSkipped(out.skipped);
      } else setSorted(remember(await sortNotes(parsed, text, ctl.signal), sent));
    } catch (e) {
      if (!ctl.signal.aborted) setError((e as Error).message);
    } finally {
      if (!ctl.signal.aborted) setBusy(false);
    }
  };
  const newCards = items.filter((i) => !i.anchor).length;
  const links = items.filter((i) => i.rel && i.parent !== null).length;

  const add = () => {
    if (!newCards) return;
    applyNotes(items);
    setText("");
    setOverrides({});
    setSorted(null);
    onClose();
  };

  /** Enter keeps the indentation; Tab / Shift+Tab indent and outdent the line. */
  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    const { selectionStart: a, selectionEnd: b, value } = el;
    const lineStart = value.lastIndexOf("\n", a - 1) + 1;
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      add();
      return;
    }
    // Edit the textarea in place (synchronously), so the cursor never lags behind fast typing.
    const put = (text: string, from: number, to: number, select: "end" | "preserve" = "end") => {
      el.setRangeText(text, from, to, select);
      setText(el.value);
    };
    if (e.key === "Enter" && !e.shiftKey) {
      const indent = value.slice(lineStart).match(/^[ \t]*/)![0];
      if (!indent) return;
      e.preventDefault();
      put(`\n${indent}`, a, b);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      if (e.shiftKey) {
        const cut = value.slice(lineStart, lineStart + 2).match(/^ {1,2}|^\t/)?.[0].length ?? 0;
        if (!cut) return;
        put("", lineStart, lineStart + cut, "preserve");
        el.setSelectionRange(Math.max(lineStart, a - cut), Math.max(lineStart, b - cut));
      } else {
        put("  ", lineStart, lineStart, "preserve");
        el.setSelectionRange(a + 2, b + 2); // the cursor moves with its line
      }
    }
  };

  const row = (it: SortedItem, i: number) => {
    const glyph = it.rel && it.dir ? GLYPH[`${it.rel}-${it.dir}`] : undefined;
    const raw = lines[it.line].trim();
    return (
      <li key={i} className="flex flex-wrap items-center gap-x-1.5 py-0.5" style={{ paddingLeft: it.depth * 14 }}>
        <span className={`bp-mono w-3 shrink-0 text-center text-[12px] ${glyph?.cls ?? ""}`} title={glyph?.say}>
          {glyph?.g ?? ""}
        </span>
        {it.anchor ? (
          <span className="bp-mono text-[11px] text-[var(--milestone)]">
            {it.anchor} {Object.values(nodes).find((n) => n.ref.toUpperCase() === it.anchor)?.title ?? "(no such card on this sheet)"}
          </span>
        ) : (
          <>
            <label className={`bp-${it.kind} relative inline-flex shrink-0 items-center gap-1 rounded-sm border border-[var(--line)] px-1 py-0.5 focus-within:border-[var(--ink)]`}>
              <span className="bp-accent"><Symbol kind={it.kind} size={11} /></span>
              <span aria-hidden className={`bp-mono text-[10px] uppercase tracking-[0.08em] ${it.explicit ? "text-[var(--ink)]" : "text-[var(--ink-dim)]"}`}>
                {KIND_META[it.kind].label}
              </span>
              {/* Invisible on top of the label, so the chip stays as short as the type's name. */}
              <select
                aria-label={`Type of “${it.title}”`}
                value={it.kind}
                onChange={(e) => setOverrides((o) => ({ ...o, [raw]: e.target.value as Kind }))}
                className="absolute inset-0 w-full cursor-pointer opacity-0"
              >
                <KindOptions aboutProblem={it.parent !== null && CAUSAL.has(items[it.parent].kind)} />
              </select>
            </label>
            <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--ink)]" title={it.title}>{it.title}</span>
            {it.strength && <span className="bp-mono shrink-0 text-[10px] text-[var(--spark)]">{STRENGTH[it.strength].label.toLowerCase()}</span>}
            {it.confidence !== undefined && <span className="bp-mono shrink-0 text-[10px] text-[var(--ink-faint)]">{it.confidence}%</span>}
            {it.status === "done" && <span className="bp-mono shrink-0 text-[10px] text-[var(--ok)]">done</span>}
            {it.why && <span className="basis-full pl-[18px] text-[10px] leading-tight text-[var(--ink-faint)]">AI: {it.why}</span>}
          </>
        )}
      </li>
    );
  };

  return (
    <div role="dialog" aria-label="Write it out" className="bp-panel pointer-events-auto flex max-h-[calc(100dvh-200px)] w-[min(640px,calc(100vw-32px))] flex-col max-md:max-h-full max-md:w-full">
      <div className="flex items-center gap-2 border-b border-[var(--line)] px-4 py-2.5">
        <span className="bp-mono text-[10px] uppercase tracking-[0.22em] text-[var(--ink-dim)]">Write it out</span>
        <button onClick={onClose} className="bp-mono ml-auto text-[11px] text-[var(--ink-dim)] hover:text-[var(--ink)]">close ✕</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <p className="text-[12px] leading-relaxed text-[var(--ink-dim)]">
          Write the way you think — one thought per line, and indent a line under what it&apos;s about. You don&apos;t need
          to pick types: the preview shows what each line becomes, and you can change any of them.
        </p>
        <textarea
          ref={area}
          autoFocus
          aria-label="Your notes"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          rows={Math.min(14, Math.max(7, lines.length + 1))}
          spellCheck
          placeholder={EXAMPLE}
          className="bp-input mt-2 w-full resize-y px-3 py-2 font-[family-name:var(--font-geist-mono)] text-[13px] leading-relaxed"
        />
        <details className="mt-2" open={!text.trim()}>
          <summary className="bp-mono cursor-pointer text-[10px] uppercase tracking-[0.14em] text-[var(--ink-faint)] hover:text-[var(--ink)]">
            Words that sort it for you
          </summary>
          <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[11px]">
            {NOTE_WORDS.map(([w, say]) => (
              <div key={w} className="contents">
                <dt className="bp-mono text-[var(--spark)]">{w}</dt>
                <dd className="text-[var(--ink-dim)]">{say}</dd>
              </div>
            ))}
          </dl>
          {!text.trim() && (
            <button onClick={() => setText(EXAMPLE)} className="bp-btn mt-2 text-[11px]">Try the example</button>
          )}
        </details>

        {items.length > 0 && (
          <div className="mt-3 border-t border-[var(--line)] pt-2">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <span className="bp-label">What it becomes</span>
              <span className="ml-auto flex gap-1">
                {sorted && <button onClick={() => { setSorted(null); setSkipped(0); }} className="bp-tool px-2 py-0.5 text-[11px]">Undo AI sort</button>}
                {via && (
                  <button onClick={() => setSetup((v) => !v)} aria-expanded={setup} aria-label="Change where notes are sorted" className="bp-tool px-2 py-0.5 text-[11px]">
                    {via === "device" ? "On this device" : "Online"} ▾
                  </button>
                )}
                <button
                  disabled={busy || !newCards}
                  onClick={() => (via ? void sort(via) : setSetup((v) => !v))}
                  aria-expanded={via ? undefined : setup}
                  className="bp-btn px-2 py-0.5 text-[11px] disabled:opacity-40"
                  title="Suggest what each line is: on this device, or online with your own key. Your words are never changed."
                >
                  {busy ? "Sorting…" : sorted ? "Sort again" : "Sort this for me (AI)"}
                </button>
              </span>
            </div>
            {setup && <SortSetup onDone={(how) => void sort(how)} />}
            {error && <p role="alert" className="mb-1 text-[11px] text-[var(--warn)]">{error} {via === "online" && <AiSetup.Forget />}</p>}
            {skipped > 0 && <p className="mb-1 text-[11px] text-[var(--ink-dim)]">{skipped === 1 ? "1 line wasn't" : `${skipped} lines weren't`} sorted: the on-device sorter only knows English.</p>}
            <ul aria-label="Preview">{items.map(row)}</ul>
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 border-t border-[var(--line)] px-4 py-2.5">
        <span className="bp-mono text-[10px] text-[var(--ink-faint)]">
          {newCards} card{newCards === 1 ? "" : "s"} · {links} link{links === 1 ? "" : "s"}
          <span className="max-md:hidden"> · ⌘/Ctrl+Enter</span>
        </span>
        <button disabled={!newCards} onClick={add} className="bp-btn bp-btn-primary ml-auto disabled:opacity-40">
          Add to the sheet
        </button>
      </div>
    </div>
  );
}
