"use client";

/** Put parsed notes on the sheet: new cards, their links, laid out as one block — one undo step. */
import { checkpoint, toastUndo } from "./history";
import { tidy } from "./layout";
import type { NoteItem } from "./notes";
import { makeNode, usePlan } from "./store";
import { NODE_W, type Edge, type PlanNode } from "./types";

export function applyNotes(items: NoteItem[]): { cards: number; links: number } {
  const s = usePlan.getState();
  const byRef = new Map(Object.values(s.nodes).map((n) => [n.ref.toUpperCase(), n]));
  const wasEmpty = Object.keys(s.nodes).length === 0;
  checkpoint();

  // 1. The cards (anchors stand for cards already on the sheet).
  const ids: (string | null)[] = items.map((it) => (it.anchor ? (byRef.get(it.anchor)?.id ?? null) : null));
  let counters = s.counters;
  const fresh: Record<string, PlanNode> = {};
  items.forEach((it, i) => {
    if (it.anchor) return;
    const [node, c] = makeNode(counters, it.kind, 0, 0, it.title);
    counters = c;
    if (it.confidence !== undefined) node.confidence = it.confidence;
    if (it.status) node.status = it.status;
    fresh[node.id] = node;
    ids[i] = node.id;
  });
  if (!Object.keys(fresh).length) return { cards: 0, links: 0 };

  // 2. Lay the new block out on its own (as Tidy would), then place it.
  const pairs: [string, string, NonNullable<NoteItem["rel"]>, NoteItem["strength"]][] = [];
  items.forEach((it, i) => {
    if (it.parent === null || !it.rel || !ids[i] || !ids[it.parent]) return;
    const [from, to] = it.dir === "down" ? [ids[it.parent]!, ids[i]!] : [ids[i]!, ids[it.parent]!];
    pairs.push([from, to, it.rel, it.strength]);
  });
  const local: Record<string, Edge> = {};
  pairs.forEach(([from, to, rel], i) => {
    if (fresh[from] && fresh[to]) local[`l${i}`] = { id: `l${i}`, from, to, rel };
  });
  const phone = window.innerWidth < 768;
  const pos = tidy(fresh, local, [], { vertical: phone, maxCols: Math.max(3, Math.floor((window.innerWidth - 700) / ((NODE_W + 76) * 0.85))) });
  const xs = Object.values(pos).map((p) => p.x);
  const ys = Object.values(pos).map((p) => p.y);
  const [minX, maxX, minY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys)];
  const anchored = items.find((it, i) => it.anchor && ids[i]);
  const anchor = anchored ? s.nodes[ids[items.indexOf(anchored)]!] : undefined;
  const others = Object.values(s.nodes);
  let ox: number;
  let oy: number;
  if (anchor) {
    // Notes under an existing card: the block goes to its left (reasons lead into it).
    ox = anchor.x - (maxX - minX) - NODE_W - 120;
    oy = anchor.y;
  } else if (others.length) {
    // Below everything, lined up with the left edge.
    ox = Math.min(...others.map((n) => n.x));
    oy = Math.max(...others.map((n) => n.y)) + 260;
  } else {
    const v = s.view;
    ox = (120 - v.x) / v.k + (phone ? 0 : 300);
    oy = (160 - v.y) / v.k;
  }
  for (const [id, p] of Object.entries(pos)) {
    fresh[id].x = Math.round((p.x - minX + ox) / 12) * 12;
    fresh[id].y = Math.round((p.y - minY + oy) / 12) * 12;
  }
  usePlan.setState((st) => ({ nodes: { ...st.nodes, ...fresh }, counters, selection: null, fresh: null }));

  // 3. The links (connect refuses loops and duplicates).
  let links = 0;
  for (const [from, to, rel, strength] of pairs) {
    const st = usePlan.getState();
    if (!st.connect(from, to, rel)) continue;
    links++;
    if (strength) st.setStrength(usePlan.getState().lastEdge!, strength);
  }
  checkpoint();

  const cards = Object.keys(fresh).length;
  const st = usePlan.getState();
  if (wasEmpty) st.fit(window.innerWidth, window.innerHeight, window.innerWidth >= 900 ? 320 : 0, 20, 0.5);
  else st.focus(Object.keys(fresh)[0], window.innerWidth, window.innerHeight, false);
  toastUndo(`Added ${cards} card${cards === 1 ? "" : "s"}${links ? ` and ${links} link${links === 1 ? "" : "s"}` : ""}`);
  return { cards, links };
}
