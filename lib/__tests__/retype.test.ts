import { describe, expect, it, vi } from "vitest";
import { relAfterRetype } from "../reason";
import { usePlan } from "../store";
import { kindChoices, KINDS } from "../types";

// The store saves to the browser's storage, which Node doesn't have.
vi.stubGlobal("window", { dispatchEvent: () => true });
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });

describe("changing a card's kind", () => {
  it("carries its links along, both ways, and back again", () => {
    const s = usePlan.getState();
    const [p, c, deeper] = [s.addNode("thought", 0, 0, "late"), s.addNode("thought", 0, 0, "phone"), s.addNode("thought", 0, 0, "bored")];
    s.connect(c, p, "supports");
    s.connect(deeper, c, "supports");
    const rels = () => Object.values(usePlan.getState().edges).map((e) => e.rel);
    s.updateNode(p, { kind: "problem" });
    s.updateNode(c, { kind: "cause" });
    expect(rels()).toEqual(["feeds", "supports"]);
    s.updateNode(deeper, { kind: "cause" });
    expect(rels()).toEqual(["feeds", "feeds"]);
    s.updateNode(c, { kind: "thought" });
    s.updateNode(c, { title: "renamed" });
    expect(rels()).toEqual(["supports", "supports"]);
  });

  it("keeps contradictions and meanings picked against the default", () => {
    expect(relAfterRetype("contradicts", ["thought", "problem"], ["cause", "problem"])).toBe("contradicts");
    expect(relAfterRetype("feeds", ["evidence", "claim"], ["claim", "claim"])).toBe("feeds");
  });

  it("offers every kind exactly once", () => {
    for (const about of [true, false]) {
      const { plain, finer } = kindChoices(about);
      expect([...plain, ...finer].sort()).toEqual([...KINDS].sort());
      expect(plain.includes("fix")).toBe(about);
    }
  });
});
