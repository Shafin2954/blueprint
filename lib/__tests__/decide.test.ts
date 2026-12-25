import { describe, expect, it } from "vitest";
import { isDecision, isDue, nextReview, rankAnswers, trackRecord } from "../decide";
import { findHoles } from "../holes";
import { decodeSheet, encodeSheet } from "../shareLink";
import { board } from "./fixtures";
import type { Kind } from "../types";

/** Three small pluses for the job, one thing that rules it out. */
function job() {
  const b = board()
    .card("q", "question", { title: "Should I take the job?" })
    .card("take", "claim", { confidence: 65 }).card("stay", "claim", { confidence: 50 })
    .card("office", "evidence", { confidence: 70 }).card("coffee", "evidence", { confidence: 70 }).card("name", "evidence", { confidence: 70 })
    .card("kids", "evidence", { confidence: 100 }).card("home", "evidence", { confidence: 100 })
    .link("take", "q", "supports").link("stay", "q", "supports")
    .link("office", "take", "supports").link("coffee", "take", "supports").link("name", "take", "supports")
    .link("kids", "take", "contradicts").link("home", "stay", "supports");
  const kids = Object.values(b.edges).find((e) => e.from === "kids")!;
  return { ...b, kids };
}

describe("decisions", () => {
  it("doesn't let small pluses bury a dealbreaker", () => {
    const { nodes, edges, kids } = job();
    const order = () => rankAnswers(nodes.q, nodes, { ...edges }).map((r) => r.a.id);
    expect(order()).toEqual(["take", "stay"]);
    kids.strength = "decisive";
    expect(order()).toEqual(["stay", "take"]);
    // A dealbreaker you don't believe in doesn't rule anything out.
    nodes.kids = { ...nodes.kids, confidence: 20 };
    expect(rankAnswers(nodes.q, nodes, { ...edges }).every((r) => !r.ruledOut.length)).toBe(true);
  });

  it("asks what matters until something is weighted, then flags leaning past a dealbreaker", () => {
    const { nodes, edges, kids } = job();
    const titles = () => findHoles(nodes, { ...edges }).map((f) => f.title);
    expect(titles()).toContain("Everything counts the same");
    expect(titles()).not.toContain("Where did this come from?");
    kids.strength = "decisive";
    expect(titles()).not.toContain("Everything counts the same");
    expect(titles()).toContain("Leaning past a dealbreaker");
    expect(titles()).not.toContain("Belief vs. evidence");
  });

  it("tells a decision from a question of fact", () => {
    const q = (title: string) => isDecision(board().card("q", "question", { title }).nodes.q);
    expect([q("Should I move?"), q("Which laptop to choose?"), q("Who took the cake?")]).toEqual([true, true, false]);
  });

  it("looks back when due, keeps score, and never shares it", async () => {
    const d = { pick: "Stay", sure: 80, at: 0, review: 100 };
    expect([isDue(d, 50), isDue(d, 100), isDue({ ...d, outcome: "good" }, 100)]).toEqual([false, true, false]);
    expect(trackRecord([d])).toBeNull();
    expect(trackRecord([{ ...d, outcome: "good" }, { ...d, sure: 60, outcome: "bad" }])).toEqual({ reviewed: 2, sure: 70, went: 50 });
    const { nodes, edges } = job();
    nodes.q = { ...nodes.q, decision: d };
    expect(nextReview(nodes)).toBe(100);
    const back = await decodeSheet(await encodeSheet({ project: "x", nodes, edges, frames: {}, counters: {} as Record<Kind, number> }));
    expect(JSON.stringify(back)).not.toContain("decision");
    expect(nodes.q.decision).toBe(d);
  });
});
