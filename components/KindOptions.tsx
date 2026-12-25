import { KIND_META, PLAIN, kindChoices, type Kind } from "@/lib/types";

/** The options of a "what is this?" picker: plain words first, the exact terms after. */
export function KindOptions({ aboutProblem, noText }: { aboutProblem: boolean; noText?: boolean }) {
  const { plain, finer } = kindChoices(aboutProblem);
  const option = (k: Kind) => (
    <option key={k} value={k}>{PLAIN[k] && plain.includes(k) ? `${PLAIN[k]} (${KIND_META[k].label.toLowerCase()})` : KIND_META[k].label}</option>
  );
  return (
    <>
      <optgroup label="In plain words">{plain.map(option)}</optgroup>
      <optgroup label="More exact">{finer.filter((k) => !(noText && k === "text")).map(option)}</optgroup>
    </>
  );
}
