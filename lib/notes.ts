/**
 * Write first, sort later: turn plain indented notes into cards and links.
 *
 *   Should I move to Berlin?
 *     Move, because rent is cheaper (70%)
 *       but deposits are huge
 *     Stay
 *       because my friends are here
 *   todo: ask my boss on Monday
 *
 * A line indented under another is about it. A few plain words say how:
 *   because / since → a reason for it      but / however / although → a reason against
 *   so / therefore  → a conclusion from it ? (or a trailing ?)         → a question
 *   why: / cause:   → a cause of it        todo: / [ ]                → a step towards it
 * and "goal:", "problem:", "root:", "fix:", "risk:", "idea:", "fact:", "claim:", "assume:"
 * name the card outright. "(80%)" at the end says how sure. "@C-01" on its own line stands
 * for an existing card, so lines under it attach to that card.
 *
 * A reason ending in "!" matters a lot; "!!" (or "(dealbreaker)") settles it on its own.
 *
 * With no marker, the card's kind follows from what it's under: under a question it's an
 * answer, under a claim a reason for it, under a problem a cause (or a fix, if it reads like
 * something to do), under a goal a step. A top line that says something is going wrong, with
 * lines under it, is a problem.
 */
import { naturalRel } from "./reason";
import { CAUSAL, type Kind, type Rel, type Status, type Strength } from "./types";

export interface NoteItem {
  /** 0-based line in the text. */
  line: number;
  depth: number;
  kind: Kind;
  title: string;
  /** Index of the item this one is under, if any. */
  parent: number | null;
  /** How this card links to its parent. */
  rel?: Rel;
  /** "up": this card → parent (a reason, an answer, a cause). "down": parent → this card (a conclusion). */
  dir?: "up" | "down";
  confidence?: number;
  /** How much a reason matters, from a trailing "!" or "!!". */
  strength?: Strength;
  status?: Status;
  /** "@C-01": stands for an existing card; nothing is created for it. */
  anchor?: string;
  /** Their own linking word: "because", "but", "so". */
  said?: "for" | "against" | "so";
  /** Kind came from an explicit marker or the user (not guessed from context). */
  explicit?: boolean;
}

type Mark = { kind?: Kind; how?: "for" | "against" | "so"; status?: Status; keep?: boolean; hedge?: boolean };

/** "since Monday", "since 2019": when, not why. */
const WHEN =
  "(?:\\d|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:january|february|march|april|may|june|july|august|september|october|november|december)\\b|yesterday|today|last|then|when|early|late|childhood|(?:this|the) (?:morning|week|month|year|summer|winter|spring|autumn|fall|start|beginning)\\b)";

/**
 * Leading markers, tried in order. `keep` leaves the words in the title ("I think…");
 * `hedge` means the words only say "not certain", so what it's under can decide the kind.
 */
const MARKERS: [RegExp, Mark][] = [
  [/^\[x\]\s*/i, { kind: "step", status: "done" }],
  [/^\[ ?\]\s*/, { kind: "step" }],
  [/^(?:todo|to do|step|task|do)\s*:\s*/i, { kind: "step" }],
  [/^goal\s*:\s*/i, { kind: "goal" }],
  [/^milestone\s*:\s*/i, { kind: "milestone" }],
  [/^(?:problem|issue|bug|symptom)\s*:\s*/i, { kind: "problem" }],
  [/^(?:why|cause)\s*:\s*/i, { kind: "cause" }],
  [/^root(?:[ -]?cause)?\s*:\s*/i, { kind: "root" }],
  [/^(?:fix|solution|countermeasure)\s*:\s*/i, { kind: "fix" }],
  [/^risk\s*:\s*/i, { kind: "risk" }],
  [/^(?:idea|spark)\s*:\s*/i, { kind: "spark" }],
  [/^(?:fact|evidence|clue|source)\s*:\s*/i, { kind: "evidence" }],
  [/^(?:claim|belief)\s*:\s*/i, { kind: "claim" }],
  [/^(?:i think|i believe|maybe)\b/i, { kind: "claim", keep: true, hedge: true }],
  [/^(?:assume|assuming|assumption)\s*:?\s*/i, { kind: "assumption" }],
  [/^(?:note|thought)\s*:\s*/i, { kind: "thought" }],
  [/^(?:snippet|code|quote)\s*:\s*/i, { kind: "snippet" }],
  [/^(?:text|heading|label)\s*:\s*/i, { kind: "text" }],
  [/^(?:conclusion)\s*:\s*/i, { kind: "conclusion" }],
  [/^because\s+/i, { how: "for" }],
  [new RegExp(`^since\\s+(?!${WHEN})`, "i"), { how: "for" }],
  [/^as\s+(?!(?:an?|soon|long|far|if|though|well|of|per|for|usual|much|many)\b)/i, { how: "for" }],
  [/^\+\s+/, { how: "for" }],
  [/^(?:but|however|although|though|yet(?!\s+(?:another|to)\b)|except)\s*,?\s+/i, { how: "against" }],
  [/^(?:so(?!\s+(?:far|many|much|that|called)\b)|therefore|thus|hence)\s*,?\s+/i, { how: "so" }],
  [/^\?\s*/, { kind: "question" }],
];

const REASONING = new Set<Kind>(["claim", "conclusion", "assumption"]);
const PLANNING = new Set<Kind>(["goal", "milestone", "step", "fix", "risk"]);

/** Reads like something to do: "block my phone after 9", "I could…", "let's…". */
const ACTION =
  /^(?:maybe\s+|i think\s+)?(?:(?:i|we)(?:'ll|’ll|\s+(?:could|should|can|will|need to|have to|must))\s|let['’]?s\s|try\s|stop\s+\w+ing\b|(?:ask|block|book|buy|cancel|compress|delete|email|hire|install|limit|reduce|remove|replace|schedule|uninstall)\s|(?:turn|switch)\s+(?:off|on|to)\s|set\s+(?:an?|up)\s|put\s)/i;

/** Reads like something going wrong. Only trusted for a top line with lines under it. */
const TROUBLE =
  /\bkeeps?\s+\w+ing\b|\b(?:can['’]?t|cannot|won['’]?t|doesn['’]?t|isn['’]?t)\s+(?:\w+\s+)?(?:work|working|sleep|focus|finish|load|start|open|keep up)\b|\bnot working\b|\b(?:broken|crash(?:es|ed|ing)?|fail(?:s|ed|ing)|stuck|struggling|too (?:slow|late|many|much|expensive))\b|\b(?:is|are|gets?|feels?)\s+(?:so |really |very )?slow\b|\balways\s+(?:late|tired|behind|stressed|broke)\b|\b(?:dropped|fell|declined)\b/i;

/** Asks something, even without the question mark: "should I learn Rust or Go". */
const ASKS = /^(?:should|shall|am|can|could|do|does|did|is|are|will|would)\s+(?:i|we|it|he|she|they|you|the|my|our|this|that|there)\b/i;

/** What an unmarked line under `parent` most likely is, and how it links. */
function guess(parent: Kind | null, how: Mark["how"], words: string, hasLines: boolean): { kind: Kind; rel?: Rel; dir?: "up" | "down" } {
  if (how === "so") return { kind: "conclusion", rel: "supports", dir: "down" };
  if (!parent) return { kind: how ? "evidence" : hasLines && TROUBLE.test(words) ? "problem" : "thought" };
  if (how === "against") {
    if (parent === "goal" || parent === "milestone") return { kind: "risk", rel: "feeds", dir: "up" };
    return { kind: "evidence", rel: "contradicts", dir: "up" };
  }
  if (how !== "for" && CAUSAL.has(parent) && ACTION.test(words)) return { kind: "fix", rel: "feeds", dir: "up" };
  if (parent === "problem" || parent === "cause") return { kind: "cause", rel: "feeds", dir: "up" };
  if (how === "for") {
    if (parent === "goal" || parent === "milestone") return { kind: "thought", rel: "supports", dir: "up" }; // why it matters
    return { kind: "evidence", rel: "supports", dir: "up" };
  }
  if (parent === "question") return { kind: "claim", rel: "supports", dir: "up" }; // an answer
  if (REASONING.has(parent) || parent === "root") return { kind: "evidence", rel: "supports", dir: "up" };
  if (PLANNING.has(parent)) return { kind: "step", rel: "feeds", dir: "up" };
  return { kind: "thought", rel: "supports", dir: "up" };
}

const ANCHOR_RE = /^@\s*([a-z]{1,2}-\d{1,3})\s*:?\s*$/i;
const MATTERS_RE = /\s*(?:(!!+|\((?:dealbreaker|deal breaker|must[- ]have|decides it)\))|(!|\((?:matters )?a lot\))|(\((?:matters )?a little\)))\s*$/i;
const CONF_RE = /\s*\(?\b(\d{1,3})\s*%\s*(?:sure)?\)?\s*$/i;

/** A line's depth and words, or null if there's nothing on it. */
function readLine(raw: string): { raw: string; indent: number; body: string } | null {
  const expanded = raw.replace(/\t/g, "  ");
  const indent = expanded.length - expanded.trimStart().length;
  const body = expanded.trim();
  // Bullets count as indentation: "- x" under "x" reads as nested in most note apps.
  const bullet = body.match(/^(?:[-*•‣]|\d+[.)])\s+/);
  const words = bullet ? body.slice(bullet[0].length) : body;
  return words ? { raw, indent: indent + (bullet ? 1 : 0), body: words } : null;
}

/**
 * Parse notes into items. `overrides` (line text → kind) are the kinds the user picked in
 * the preview; `existing` maps refs of cards on the sheet to their kinds, for "@C-01".
 */
export function parseNotes(text: string, overrides: Record<string, Kind> = {}, existing: Record<string, Kind> = {}): NoteItem[] {
  const items: NoteItem[] = [];
  const stack: { indent: number; item: number }[] = [];
  const rows = text.split("\n").map(readLine);
  rows.forEach((row, line) => {
    if (!row) return;
    const { raw, indent } = row;
    let body = row.body;
    const hasLines = (rows.slice(line + 1).find((r) => r)?.indent ?? 0) > indent;
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    const parent = stack.length ? stack[stack.length - 1].item : null;
    const parentKind = parent === null ? null : items[parent].kind;

    const anchor = body.match(ANCHOR_RE);
    if (anchor) {
      const ref = anchor[1].toUpperCase();
      items.push({ line, depth: stack.length, kind: existing[ref] ?? "thought", title: ref, parent, anchor: ref });
      stack.push({ indent, item: items.length - 1 });
      return;
    }

    let mark: Mark = {};
    for (const [re, m] of MARKERS) {
      const hit = body.match(re);
      if (!hit) continue;
      // "maybe the new page" under a problem is a possible cause, not a separate claim.
      mark = m.hedge && parentKind && CAUSAL.has(parentKind) ? {} : m;
      if (!m.keep) body = body.slice(hit[0].length);
      break;
    }
    // "!" and "(80%)" can come in either order.
    let strength: Strength | undefined;
    const takeStrength = () => {
      const m = body.match(MATTERS_RE);
      if (!m || m.index === 0) return;
      strength = m[1] ? "decisive" : m[2] ? "strong" : "weak";
      body = body.slice(0, m.index).trim();
    };
    const plain = body;
    takeStrength();
    let confidence: number | undefined;
    const conf = body.match(CONF_RE);
    if (conf && +conf[1] <= 100) {
      confidence = +conf[1];
      body = body.slice(0, conf.index).trim();
    }
    if (!strength) takeStrength();
    if (body.startsWith("?")) body = body.slice(1).trim();
    const question = !mark.kind && (/\?\s*$/.test(body) || ASKS.test(body));
    let title = body.replace(/^\s*[:,-]\s*/, "").trim();
    if (!title) return;
    if ((mark.kind === "question" || question) && !title.endsWith("?")) title += "?";
    title = title[0].toUpperCase() + title.slice(1);

    const g = guess(parentKind, mark.how, title, hasLines);
    const marked = mark.kind ?? (question ? "question" : undefined);
    const picked = overrides[raw.trim()];
    const kind: Kind = picked ?? marked ?? g.kind;
    let rel = g.rel;
    let dir = g.dir;
    if (parentKind && (picked || marked)) {
      // Named outright: link it the natural way for the two kinds.
      if (mark.how === "against") [rel, dir] = ["contradicts", "up"];
      else if (mark.how === "so") [rel, dir] = ["supports", "down"];
      else [rel, dir] = [naturalRel(kind, parentKind), "up"];
    }
    if (kind === "text" || parentKind === "text") rel = dir = undefined;
    if (!parentKind) rel = dir = undefined;
    const weighs = rel === "supports" || rel === "contradicts";
    // Not a reason for anything: "Finally!" is just how it was said.
    if (strength && !weighs && /!\s*$/.test(plain)) title = `${title}!`.slice(0, 200);
    items.push({
      line,
      depth: stack.length,
      kind,
      title: title.slice(0, 200),
      parent: parentKind ? parent : null,
      rel,
      dir,
      ...(strength && weighs ? { strength } : {}),
      ...(confidence !== undefined ? { confidence } : {}),
      ...(mark.how ? { said: mark.how } : {}),
      ...(mark.status ? { status: mark.status } : {}),
      ...(picked || (marked && !mark.hedge) ? { explicit: true } : {}),
    });
    stack.push({ indent, item: items.length - 1 });
  });
  return items;
}

/** The words that do the sorting, for the cheat sheet. */
export const NOTE_WORDS: [string, string][] = [
  ["indent", "under the line above: it's about that"],
  ["because …", "a reason for it"],
  ["but …", "a reason against it"],
  ["so …", "a conclusion from it"],
  ["… ?", "a question (under a question: an answer)"],
  ["why: …", "a cause of it"],
  ["I keep …  is broken", "with lines under it: a problem and its causes"],
  ["I could …  let's …", "under a problem or cause: a fix"],
  ["todo: …  or  [ ] …", "a step towards it"],
  ["(80%)", "how sure you are"],
  ["… !", "a reason that matters a lot"],
  ["… !!", "a reason that decides it: a dealbreaker or must-have"],
  ["goal: problem: root: fix: risk: idea: fact: claim: assume:", "name the card outright"],
  ["@C-01", "an existing card: lines under it attach to it"],
];
