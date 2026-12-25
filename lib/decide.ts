/**
 * Decisions: weighing options by how much each reason matters (not only how sure you are
 * of it), and looking back later at how the decision turned out.
 */
import { cachedBalance, weight, type Balance } from "./reason";
import type { Decision, Edge, PlanNode, Strength } from "./types";

type Nodes = Record<string, PlanNode>;
type Edges = Record<string, Edge>;

/** "Should I…", "pick a…": a question about what to do, rather than about what's true. */
export const isDecision = (q: PlanNode) =>
  q.kind === "question" && (!!q.decision || /\b(should|shall|ought to|choose|pick|decide|deciding|better to|worth)\b/i.test(q.title));

/** What a link's strength means for a reason in a decision. */
export const MATTERS: Record<Strength, string> = { weak: "a little", normal: "some", strong: "a lot", decisive: "decides it" };

export interface Reason {
  edge: Edge;
  node: PlanNode;
  side: "for" | "against";
}

/** The cards that bear directly on one answer. */
export function reasonsOf(id: string, nodes: Nodes, edges: Edges): Reason[] {
  const out: Reason[] = [];
  for (const edge of Object.values(edges)) {
    if (edge.rel === "supports" && edge.to === id && nodes[edge.from]) out.push({ edge, node: nodes[edge.from], side: "for" });
    if (edge.rel === "contradicts" && (edge.to === id || edge.from === id)) {
      const node = nodes[edge.to === id ? edge.from : edge.to];
      if (node) out.push({ edge, node, side: "against" });
    }
  }
  return out;
}

export interface Ranked {
  a: PlanNode;
  b: Balance;
  /** Reasons against that settle it on their own (and that you believe): no pile of small pluses outweighs one. */
  ruledOut: PlanNode[];
}

/** Candidate answers to a question, best first. Ruled-out ones go last, whatever else is for them. */
export function rankAnswers(q: PlanNode, nodes: Nodes, edges: Edges): Ranked[] {
  const net = (r: Ranked) => r.b.forW - r.b.againstW;
  return Object.values(edges)
    .filter((e) => e.to === q.id && e.rel !== "contradicts" && nodes[e.from])
    .map((e) => nodes[e.from])
    .filter((a) => a.kind === "claim" || a.kind === "conclusion")
    .map((a) => ({
      a,
      b: cachedBalance(a.id, nodes, edges),
      ruledOut: reasonsOf(a.id, nodes, edges)
        .filter((r) => r.side === "against" && r.edge.strength === "decisive" && weight(r.node) >= 50)
        .map((r) => r.node),
    }))
    .sort(
      (x, y) =>
        Number(x.ruledOut.length > 0) - Number(y.ruledOut.length > 0) ||
        Number(y.b.score !== null) - Number(x.b.score !== null) ||
        net(y) - net(x),
    );
}

const DAY = 86_400_000;
export const REVIEW_IN: [string, number][] = [["In a week", 7], ["In a month", 30], ["In 3 months", 91], ["In a year", 365]];
export const inDays = (days: number, from = Date.now()) => from + days * DAY;

export const isDue = (d: Decision | undefined, now = Date.now()) => !!d && !d.outcome && !!d.review && d.review <= now;

/** When the next look back on this sheet is due (past or future), if any. */
export function nextReview(nodes: Nodes): number | undefined {
  const at = Object.values(nodes).flatMap((n) => (n.kind === "question" && n.decision?.review && !n.decision.outcome ? [n.decision.review] : []));
  return at.length ? Math.min(...at) : undefined;
}

export interface TrackRecord {
  reviewed: number;
  /** Average "how sure" when deciding, 0–100. */
  sure: number;
  /** How it went: well = 100, mixed = 50, badly = 0; averaged. */
  went: number;
}

/** How sure you were against how things turned out, over every decision you've looked back on. */
export function trackRecord(ds: Decision[]): TrackRecord | null {
  const done = ds.filter((d) => d.outcome);
  if (!done.length) return null;
  const avg = (xs: number[]) => Math.round(xs.reduce((a, b) => a + b, 0) / xs.length);
  return {
    reviewed: done.length,
    sure: avg(done.map((d) => d.sure)),
    went: avg(done.map((d) => (d.outcome === "good" ? 100 : d.outcome === "mixed" ? 50 : 0))),
  };
}
