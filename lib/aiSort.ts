/** Laying the AI's suggestions over parsed notes. What the user marked or indented always wins. */
import type { NoteItem } from "./notes";
import { naturalRel } from "./reason";
import type { Kind } from "./types";

export const SORT_KINDS: Kind[] = ["thought", "spark", "question", "problem", "cause", "root", "fix", "evidence", "claim", "assumption", "conclusion", "goal", "step", "risk"];

export interface Sorted {
  /** 1-based position among the notes sent. */
  n: number;
  kind: Kind;
  about: number | null;
  how: "for" | "against" | "follows";
  why: string;
}

export interface SortedItem extends NoteItem {
  /** Why the AI thinks so, when it changed something. */
  why?: string;
}

/** Suggestions kept by what each line said, so they survive edits to other lines. */
export type Remembered = Map<string, Omit<Sorted, "n" | "about"> & { about: string | null }>;

export function remember(sorted: Sorted[], lines: string[]): Remembered {
  return new Map(
    sorted.filter((s) => s && lines[s.n - 1]).map((s) => [lines[s.n - 1], { kind: s.kind, how: s.how, why: s.why, about: s.about === null ? null : (lines[s.about - 1] ?? null) }]),
  );
}

export function recall(mem: Remembered, lines: string[]): Sorted[] {
  return lines.flatMap((l, i) => {
    const m = mem.get(l);
    if (!m) return [];
    const about = m.about === null ? -1 : lines.indexOf(m.about);
    return [{ ...m, n: i + 1, about: about < 0 ? null : about + 1 }];
  });
}

/**
 * Apply suggestions to the items they were asked about (same order). Returns the items as
 * a tree in reading order. Anything malformed is ignored, leaving that line as it was.
 */
export function applySort(items: NoteItem[], sorted: Sorted[], picked: (it: NoteItem) => boolean = () => false): SortedItem[] {
  const by = new Map(sorted.filter((s) => s && Number.isInteger(s.n) && SORT_KINDS.includes(s.kind)).map((s) => [s.n - 1, s]));
  const next: SortedItem[] = items.map((it, i) => {
    const s = by.get(i);
    if (!s || it.anchor || it.explicit || picked(it)) return { ...it };
    return { ...it, kind: s.kind };
  });

  // Where the notes were flat, take the suggested parent, unless it would make a loop.
  next.forEach((it, i) => {
    const s = by.get(i);
    if (!s || it.anchor || it.parent !== null || s.about === null || !Number.isInteger(s.about)) return;
    const p = s.about - 1;
    if (!next[p] || next[p].kind === "text" || it.kind === "text") return;
    for (let up: number | null = p; up !== null; up = next[up].parent) if (up === i) return;
    it.parent = p;
  });

  next.forEach((it, i) => {
    if (it.anchor || it.parent === null || it.kind === "text") return;
    const parent = next[it.parent].kind;
    const was = items[i];
    const how = by.get(i)?.how;
    // "but…" and "so…" are the user's own words for it.
    const against = was.said === "against" || (!was.said && how === "against" && it.kind !== "risk");
    const follows = was.said === "so" || (!was.said && how === "follows" && it.kind === "conclusion");
    if (against) [it.rel, it.dir] = parent === "goal" || parent === "milestone" ? ["feeds", "up"] : ["contradicts", "up"];
    else if (follows) [it.rel, it.dir] = ["supports", "down"];
    else [it.rel, it.dir] = [naturalRel(it.kind, parent), "up"];
    if (it.rel === "feeds") delete it.strength;
  });
  next.forEach((it, i) => {
    if (it.kind !== items[i].kind || it.parent !== items[i].parent) it.why = String(by.get(i)?.why ?? "").slice(0, 80);
  });

  // Reading order: each line right after what it's about.
  const order: number[] = [];
  const walk = (i: number, depth: number) => {
    order.push(i);
    next[i].depth = depth;
    next.forEach((it, j) => it.parent === i && walk(j, depth + 1));
  };
  next.forEach((it, i) => it.parent === null && walk(i, 0));
  const at = new Map(order.map((i, k) => [i, k]));
  return order.map((i) => ({ ...next[i], parent: next[i].parent === null ? null : at.get(next[i].parent!)! }));
}
