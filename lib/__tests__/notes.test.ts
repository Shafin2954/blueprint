import { describe, expect, it } from "vitest";
import { parseNotes } from "../notes";

const shape = (text: string, o = {}, ex = {}) =>
  parseNotes(text, o, ex).map((i) => [i.kind, i.title, i.parent, i.rel ?? "", i.dir ?? "", i.confidence ?? ""]);

describe("notes → cards", () => {
  it("reads a decision from plain indented sentences", () => {
    const text = [
      "Should I move to Berlin?",
      "  Move (70%)",
      "    because rent is cheaper",
      "    but deposits are huge",
      "  Stay",
      "    because my friends are here",
      "  ? can I work remotely",
      "todo: ask my boss on Monday",
    ].join("\n");
    expect(shape(text)).toEqual([
      ["question", "Should I move to Berlin?", null, "", "", ""],
      ["claim", "Move", 0, "supports", "up", 70],
      ["evidence", "Rent is cheaper", 1, "supports", "up", ""],
      ["evidence", "Deposits are huge", 1, "contradicts", "up", ""],
      ["claim", "Stay", 0, "supports", "up", ""],
      ["evidence", "My friends are here", 4, "supports", "up", ""],
      ["question", "Can I work remotely?", 0, "feeds", "up", ""],
      ["step", "Ask my boss on Monday", null, "", "", ""],
    ]);
  });

  it("reads a chain of whys and a plan", () => {
    const text = ["problem: late for work", "  because I leave late", "    why: mornings are slow", "      root: scrolling in bed", "        fix: phone charges outside", "          [ ] buy a charger"].join("\n");
    expect(shape(text).map((r) => [r[0], r[2], r[3]])).toEqual([
      ["problem", null, ""],
      ["cause", 0, "feeds"],
      ["cause", 1, "feeds"],
      ["root", 2, "feeds"],
      ["fix", 3, "feeds"],
      ["step", 4, "feeds"],
    ]);
    const plan = shape("goal: run 5k\n  because I want energy\n  but my knee hurts\n  - buy shoes\n  - [x] sign up");
    expect(plan.map((r) => [r[0], r[3]])).toEqual([["goal", ""], ["thought", "supports"], ["risk", "feeds"], ["step", "feeds"], ["step", "feeds"]]);
    expect(parseNotes("goal: x\n  [x] done thing")[1].status).toBe("done");
  });

  it("treats bullets as nesting, 'so' as a conclusion, and anchors existing cards", () => {
    expect(shape("Prices rose\n- so people buy less").map((r) => [r[0], r[2], r[4]])).toEqual([["thought", null, ""], ["conclusion", 0, "down"]]);
    const a = parseNotes("@C-01\n  because new data", {}, { "C-01": "claim" });
    expect(a[0]).toMatchObject({ anchor: "C-01", kind: "claim" });
    expect(a[1]).toMatchObject({ kind: "evidence", parent: 0, rel: "supports" });
  });

  it("reads a problem, its causes and fixes with no marker words", () => {
    const text = ["I keep missing deadlines", "  I start too late", "    my phone distracts me", "      block my phone after 9", "  maybe the meetings", "  I could plan on Sunday"].join("\n");
    expect(shape(text).map((r) => [r[0], r[2], r[3]])).toEqual([
      ["problem", null, ""], ["cause", 0, "feeds"], ["cause", 1, "feeds"], ["fix", 2, "feeds"], ["cause", 0, "feeds"], ["fix", 0, "feeds"],
    ]);
    // Nothing under it: a loose line stays a thought.
    expect(shape("I keep missing deadlines\nbuy milk").map((r) => r[0])).toEqual(["thought", "thought"]);
    expect(shape("problem: tired\n  because I put work first")[1][0]).toBe("cause");
  });

  it("doesn't mistake when, who or how much for a reason or conclusion", () => {
    for (const t of ["Since Monday the site is down", "As a user I want dark mode", "So many meetings", "So far it works", "Yet another tool"])
      expect(shape(t)).toEqual([["thought", t, null, "", "", ""]]);
    expect(shape("Move\n  since rent is cheaper\n  as my friends live there").slice(1).map((r) => [r[0], r[1]])).toEqual([
      ["evidence", "Rent is cheaper"], ["evidence", "My friends live there"],
    ]);
  });

  it("reads how much a reason matters, in either order with how sure", () => {
    const items = parseNotes("Move\n  but I'd never see my kids!! (90%)\n  because sun (80%) !\n  because coffee (a little)\n  because it was free\nFinally!");
    expect(items.map((i) => [i.title, i.strength, i.confidence])).toEqual([
      ["Move", undefined, undefined], ["I'd never see my kids", "decisive", 90], ["Sun", "strong", 80], ["Coffee", "weak", undefined], ["It was free", undefined, undefined], ["Finally!", undefined, undefined],
    ]);
  });

  it("knows a question without its question mark", () => {
    expect(shape("should I learn Rust or Go")[0].slice(0, 2)).toEqual(["question", "Should I learn Rust or Go?"]);
  });

  it("lets the preview override a guessed kind", () => {
    const items = parseNotes("Should I?\n  Maybe later", { "Maybe later": "conclusion" });
    expect(items[1]).toMatchObject({ kind: "conclusion", explicit: true });
  });
});
