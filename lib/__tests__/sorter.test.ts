import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseNotes } from "../notes";
import { isForeign, read, withContext } from "../sorter";
import { encodePair, readVocab } from "../wordpiece";
import expected from "./wordpiece.json";

describe("on-device sorter", () => {
  it("splits text exactly as the tokenizer it was trained with", () => {
    const vocab = readVocab(readFileSync("public/sorter/vocab.txt", "utf8"));
    for (const { a, b, ids } of expected) expect(encodePair(a, b, vocab)).toEqual({ ids: ids[0], types: ids[1] });
    const long = encodePair("word ".repeat(300), "x ".repeat(300), vocab);
    expect(long.ids).toHaveLength(128);
    expect(long.types).toHaveLength(128);
  });

  it("gives each line its surroundings, and a blank line starts afresh", () => {
    expect(withContext(parseNotes("late again\nphone in bed\n\nlearn piano"))).toEqual([
      ["late again", "first line | before:  | after: phone in bed"],
      ["phone in bed", "first: late again | before: late again | after: "],
      ["learn piano", "first line | before:  | after: "],
    ]);
  });

  it("marks close calls as unsure, and leaves other scripts alone", () => {
    const row = (best: number, by: number) => Array.from({ length: 13 }, (_, i) => (i === best ? by : 0));
    expect(read([...row(7, 9), ...row(1, 1)], 2)).toEqual([{ kind: "problem", sure: true }, { kind: "cause", sure: false }]);
    expect([isForeign("আমি দেরি করি"), isForeign("café at 7"), isForeign("42")]).toEqual([true, false, false]);
  });
});
