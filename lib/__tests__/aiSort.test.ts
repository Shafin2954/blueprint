import { describe, expect, it } from "vitest";
import { applySort, recall, remember, type Sorted } from "../aiSort";
import { parseNotes } from "../notes";

const s = (n: number, kind: Sorted["kind"], about: number | null = null, how: Sorted["how"] = "for"): Sorted => ({ n, kind, about, how, why: "x" });
const shape = (items: ReturnType<typeof applySort>) => items.map((i) => [i.kind, i.title, i.parent, i.rel ?? "", i.dir ?? "", i.depth]);

describe("AI suggestions over notes", () => {
  it("sorts flat notes into a linked tree, in reading order", () => {
    const items = parseNotes("sleeping at 3am\ntea at 10pm\nfelt awful\nphone in the kitchen");
    expect(shape(applySort(items, [s(1, "problem"), s(2, "cause", 1), s(3, "thought"), s(4, "fix", 2)]))).toEqual([
      ["problem", "Sleeping at 3am", null, "", "", 0],
      ["cause", "Tea at 10pm", 0, "feeds", "up", 1],
      ["fix", "Phone in the kitchen", 1, "feeds", "up", 2],
      ["thought", "Felt awful", null, "", "", 0],
    ]);
  });

  it("never overrides what you marked, picked or indented, but reads which side an unmarked reason is on", () => {
    const items = parseNotes("goal: run 5k\nRust\n  steep to learn\n  but slow builds\n  because the job wants it");
    const out = applySort(items, [s(1, "problem"), s(2, "claim"), s(3, "evidence", 1, "against"), s(4, "evidence", 2, "for"), s(5, "evidence", 2, "against")]);
    expect(out.map((i) => [i.kind, i.parent, i.rel ?? ""])).toEqual([["goal", null, ""], ["claim", null, ""], ["evidence", 1, "contradicts"], ["evidence", 1, "contradicts"], ["evidence", 1, "supports"]]);
    const picked = parseNotes("Rust", { Rust: "goal" });
    expect(applySort(picked, [s(1, "claim")])[0].kind).toBe("goal");
  });

  it("survives nonsense: loops, missing lines, unknown kinds", () => {
    const items = parseNotes("a\nb\nc");
    const out = applySort(items, [s(1, "cause", 2), s(2, "cause", 1), s(3, "banana" as never, 99), s(9, "goal")]);
    expect(out).toHaveLength(3);
    expect(out.filter((i) => i.parent === null).length).toBeGreaterThan(0);
    expect(out.find((i) => i.title === "C")!.kind).toBe("thought");
  });

  it("keeps suggestions for lines you didn't touch when you edit another", () => {
    const mem = remember([s(1, "problem"), s(2, "cause", 1)], ["late", "phone"]);
    expect(recall(mem, ["new line", "late", "phone"])).toMatchObject([{ n: 2, kind: "problem", about: null }, { n: 3, kind: "cause", about: 2 }]);
    expect(recall(mem, ["late!", "phone"])).toMatchObject([{ n: 2, about: null }]);
  });
});
