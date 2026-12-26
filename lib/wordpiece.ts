/** Splitting text into the pieces the on-device sorter was trained on (BERT's uncased WordPiece). */
export type Vocab = Map<string, number>;

export const readVocab = (text: string): Vocab => new Map(text.replace(/\n$/, "").split("\n").map((w, i) => [w, i]));

const PUNCT = /[!-/:-@[-`{-~\p{P}]/u;
const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\u{20000}-\u{2fa1f}]/u;

function words(text: string): string[] {
  const clean = text.replace(/[\u0000\ufffd]/g, "").toLowerCase().normalize("NFD").replace(/\p{Mn}/gu, "");
  let out = "";
  for (const ch of clean) {
    if (/\s/u.test(ch)) out += " ";
    else if (/[\p{Cc}\p{Cf}]/u.test(ch)) continue;
    else out += PUNCT.test(ch) || CJK.test(ch) ? ` ${ch} ` : ch;
  }
  return out.split(" ").filter(Boolean);
}

function pieces(text: string, vocab: Vocab): number[] {
  const unk = vocab.get("[UNK]")!;
  return words(text).flatMap((word) => {
    const chars = [...word];
    if (chars.length > 100) return [unk];
    const out: number[] = [];
    for (let from = 0; from < chars.length; ) {
      let to = chars.length;
      let id: number | undefined;
      for (; to > from; to--) {
        id = vocab.get((from ? "##" : "") + chars.slice(from, to).join(""));
        if (id !== undefined) break;
      }
      if (id === undefined) return [unk];
      out.push(id);
      from = to;
    }
    return out;
  });
}

/** Two texts as one input: ids, and which of the two each piece belongs to. */
export function encodePair(a: string, b: string, vocab: Vocab, max = 128): { ids: number[]; types: number[] } {
  const cls = vocab.get("[CLS]")!;
  const sep = vocab.get("[SEP]")!;
  const first = pieces(a, vocab).slice(0, max / 2);
  const second = pieces(b, vocab).slice(0, max - 3 - first.length);
  return {
    ids: [cls, ...first, sep, ...second, sep],
    types: [...Array(first.length + 2).fill(0), ...Array(second.length + 1).fill(1)],
  };
}
