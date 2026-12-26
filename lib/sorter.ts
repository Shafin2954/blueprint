"use client";

/**
 * Sorting notes on this device: a small model that says what kind each line is. Nothing is
 * downloaded until you ask, and your notes never leave the browser. It only names lines;
 * links still come from indenting and from words like "because".
 *
 * How it was trained and how to check it: tools/sorter/README.md
 */
import { useSyncExternalStore } from "react";
import type { Sorted } from "./aiSort";
import type { NoteItem } from "./notes";
import type { Kind } from "./types";
import { encodePair, readVocab, type Vocab } from "./wordpiece";

const BASE = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/sorter`;
// Not "blueprint-…": the service worker clears caches with that prefix when it updates.
const CACHE = "sorter-blueprint-v1";
const PREF = "blueprint-sort-on-device";
export const SORTER_MB = 38;

/** The model's answers, in the order it gives them. */
const LABELS: Kind[] = ["assumption", "cause", "claim", "conclusion", "evidence", "fix", "goal", "problem", "question", "risk", "spark", "step", "thought"];
/** Below this it was right less than half the time in testing, so the line is marked as a guess. */
const SURE = 0.6;

/* ---- the download ---- */

export interface SorterState {
  status: "unknown" | "none" | "loading" | "ready";
  /** 0–1 while loading. */
  done: number;
  /** Chosen as the way to sort. */
  chosen: boolean;
}
const START: SorterState = { status: "unknown", done: 0, chosen: false };
let state = START;
const listeners = new Set<() => void>();
const set = (patch: Partial<SorterState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export const useSorter = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      if (state.status === "unknown") void look();
      return () => listeners.delete(l);
    },
    () => state,
    () => START,
  );

/** What's already here from last time? */
async function look() {
  let chosen = false;
  try {
    chosen = localStorage.getItem(PREF) === "1";
  } catch {}
  let ready = false;
  try {
    ready = !!(await (await caches.open(CACHE)).match("ready"));
  } catch {}
  if (state.status === "unknown") set({ status: ready ? "ready" : "none", chosen: chosen && ready });
}

export function chooseSorter(on: boolean) {
  try {
    if (on) localStorage.setItem(PREF, "1");
    else localStorage.removeItem(PREF);
  } catch {}
  set({ chosen: on });
}

let stopper: AbortController | null = null;
export const cancelDownload = () => stopper?.abort();

/** Fetch the model and what runs it, once. Resolves true when it's ready, false if cancelled. */
export async function downloadSorter(): Promise<boolean> {
  if (state.status === "ready") return true;
  if (state.status === "loading") return false;
  if (typeof caches === "undefined" || typeof WebAssembly === "undefined") throw new Error("This browser can't run the on-device sorter.");
  const ctl = new AbortController();
  stopper = ctl;
  set({ status: "loading", done: 0 });
  try {
    const get = async (name: string) => {
      const res = await fetch(`${BASE}/${name}`, { signal: ctl.signal, cache: "no-cache" });
      if (!res.ok || !res.body) throw new Error("missing");
      return res;
    };
    const { files } = (await (await get("files.json")).json()) as { files: { name: string; bytes: number }[] };
    const total = files.reduce((n, f) => n + f.bytes, 0);
    await caches.delete(CACHE);
    const cache = await caches.open(CACHE);
    let got = 0;
    for (const f of files) {
      const reader = (await get(f.name)).body!.getReader();
      const parts: Uint8Array<ArrayBuffer>[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parts.push(value);
        size += value.length;
        got += value.length;
        set({ done: Math.min(1, got / total) });
      }
      if (size !== f.bytes) throw new Error("incomplete");
      await cache.put(f.name, new Response(new Blob(parts)));
    }
    ctl.signal.throwIfAborted();
    await cache.put("ready", new Response("1"));
    set({ status: "ready" });
    return true;
  } catch (e) {
    await caches.delete(CACHE).catch(() => {});
    set({ status: "none", done: 0 });
    if (ctl.signal.aborted) return false;
    if ((e as Error).name === "QuotaExceededError") throw new Error("There isn't enough free space in this browser for the download.");
    throw new Error("The download didn't finish. Check your connection and try again.");
  } finally {
    stopper = null;
  }
}

export async function removeSorter() {
  stop();
  chooseSorter(false);
  await caches.delete(CACHE).catch(() => {});
  set({ status: "none", done: 0 });
}

/* ---- running it ---- */

type Reply = { id: number; logits?: number[]; error?: string };
interface Running {
  ask: (msg: object, transfer?: Transferable[]) => Promise<Reply>;
  vocab: Vocab;
  end: () => void;
}
let running: Promise<Running> | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;

function stop() {
  clearTimeout(idle);
  void running?.then((r) => r.end()).catch(() => {});
  running = null;
}

async function start(): Promise<Running> {
  const cache = await caches.open(CACHE);
  const [runtime, wasm, vocab, model] = await Promise.all(["runtime.mjs", "runtime.wasm", "vocab.txt", "model.onnx"].map((n) => cache.match(n)));
  if (!runtime || !wasm || !vocab || !model) {
    // The browser cleared it to free space.
    chooseSorter(false);
    set({ status: "none", done: 0 });
    throw new Error("The on-device sorter is no longer in this browser. Download it again to use it.");
  }
  const worker = new Worker(`${BASE}/worker.mjs`, { type: "module" });
  const waiting = new Map<number, { ok: (r: Reply) => void; no: (e: Error) => void }>();
  let next = 0;
  const fail = (e: Error) => {
    waiting.forEach((w) => w.no(e));
    waiting.clear();
  };
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    const w = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error) w?.no(new Error(data.error));
    else w?.ok(data);
  };
  worker.onerror = () => fail(new Error("worker"));
  const ask: Running["ask"] = (msg, transfer = []) =>
    new Promise((ok, no) => {
      const id = next++;
      waiting.set(id, { ok, no });
      worker.postMessage({ ...msg, id }, transfer);
    });
  const end = () => {
    worker.terminate();
    fail(new Error("stopped"));
  };
  try {
    const [wasmBuf, modelBuf] = await Promise.all([wasm.arrayBuffer(), model.arrayBuffer()]);
    await ask({ runtime: await runtime.text(), wasm: wasmBuf, model: modelBuf }, [wasmBuf, modelBuf]);
    return { ask, vocab: readVocab(await vocab.text()), end };
  } catch (e) {
    end();
    throw e;
  }
}

/** Mostly letters it was never taught (it only knows English)? */
export const isForeign = (text: string) => {
  const letters = text.match(/\p{L}/gu) ?? [];
  return letters.filter((c) => !/\p{Script=Latin}/u.test(c)).length > letters.length / 2;
};

/** Each line with what's around it, the way the model was trained: a blank line starts a new note. */
export function withContext(items: Pick<NoteItem, "line" | "title">[]): [string, string][] {
  const say = items.map((it) => it.title.trim().toLowerCase());
  let first = 0;
  return items.map((it, i) => {
    if (i && it.line !== items[i - 1].line + 1) first = i;
    const ends = i + 1 >= items.length || items[i + 1].line !== it.line + 1;
    const at = i === first ? "first line" : `first: ${say[first]}`;
    return [say[i], `${at} | before: ${i === first ? "" : say[i - 1]} | after: ${ends ? "" : say[i + 1]}`];
  });
}

/** Turn the model's scores for each line into suggestions. */
export function read(logits: number[], n: number): { kind: Kind; sure: boolean }[] {
  return Array.from({ length: n }, (_, i) => {
    const row = logits.slice(i * LABELS.length, (i + 1) * LABELS.length);
    const top = Math.max(...row);
    const p = 1 / row.reduce((sum, x) => sum + Math.exp(x - top), 0);
    return { kind: LABELS[row.indexOf(top)], sure: p >= SURE };
  });
}

/** Say what each line is, on this device. `skipped` counts lines not in a script it knows. */
export async function sortOnDevice(items: NoteItem[]): Promise<{ sorted: Sorted[]; skipped: number }> {
  clearTimeout(idle);
  const mine = (running ??= start());
  let r: Running;
  try {
    r = await mine;
  } catch (e) {
    if (running === mine) running = null;
    if (/no longer/.test((e as Error).message)) throw e;
    throw new Error("The on-device sorter couldn't start here. Try again, or sort online with your own key.");
  }
  try {
    const all = withContext(items).map(([a, b], i) => ({ i, ...encodePair(a, b, r.vocab) }));
    const known = all.filter((x) => items[x.i].title.trim() && !isForeign(items[x.i].title));
    const sorted: Sorted[] = [];
    for (let at = 0; at < known.length; at += 16) {
      const batch = known.slice(at, at + 16);
      const cols = Math.max(...batch.map((x) => x.ids.length));
      const grid = (f: (x: (typeof batch)[number], c: number) => number) => BigInt64Array.from(batch.flatMap((x) => Array.from({ length: cols }, (_, c) => BigInt(f(x, c)))));
      const { logits } = await r.ask({ rows: batch.length, cols, ids: grid((x, c) => x.ids[c] ?? 0), types: grid((x, c) => x.types[c] ?? 0), mask: grid((x, c) => (c < x.ids.length ? 1 : 0)) });
      read(logits!, batch.length).forEach(({ kind, sure }, k) => sorted.push({ n: batch[k].i + 1, kind, about: null, how: "for", why: sure ? "" : "not sure, check this one" }));
    }
    return { sorted, skipped: items.filter((it) => isForeign(it.title)).length };
  } catch {
    stop();
    throw new Error("The on-device sorter stopped. Try again.");
  } finally {
    // It holds a fair bit of memory, so let it go when it's not being used.
    clearTimeout(idle);
    idle = setTimeout(stop, 120_000);
  }
}
