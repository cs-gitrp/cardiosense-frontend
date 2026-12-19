/** "Likely" or "possible": the word a finding's "likely" call has earned.
 *
 * A "likely" call limits false alarms per ECG, so for a rare finding most of them can still be wrong (third-degree block:
 * right 1 time in 19). A finding keeps the word "likely" only if at least half of those calls were right on calibration
 * ECGs; the rest say "possible". The call itself never changes. Readings since 19 Dec 2026 carry this (`in_testing`);
 * saved, offline and older ones get it from the same results file, so a finding has one word on every page. */
import data from "./call-words.json";
import type { Call } from "./types";

export type LikelyWord = "likely" | "possible";
export interface InTesting {
  word: LikelyWord;
  /** Of the "likely" calls on test ECGs, how many were right. null: not measured for this kind of recording. */
  right: number | null;
  calls: number | null;
  /** null when not measured, or under 10 calls: too few to judge. */
  share: number | null;
  ci95: [number, number] | null;
}
type Called = { code: string; call: Call | null; in_testing?: InTesting | null };

const FINDINGS = data.findings as unknown as Record<string, InTesting>;

/** What testing showed for this finding. `measured` false (short or partial-lead recordings): the word without counts. */
export function inTesting(s: { code: string; in_testing?: InTesting | null }, measured = true): InTesting {
  const known = s.in_testing ?? FINDINGS[s.code];
  if (!known) return { word: "possible", right: null, calls: null, share: null, ci95: null };
  return s.in_testing || measured ? known : { word: known.word, right: null, calls: null, share: null, ci95: null };
}

/** The word to show for a call; "possible" is a weaker "likely", never a separate call. */
export function callWord(s: Called): LikelyWord | "unlikely" | "can't tell" | null {
  return s.call === "likely" ? inTesting(s).word : s.call;
}

/** "likely" calls split by the word they earned, each in the order given. */
export function splitLikely<T extends Called>(statements: readonly T[]): { likely: T[]; possible: T[] } {
  const called = statements.filter((s) => s.call === "likely");
  return { likely: called.filter((s) => inTesting(s).word === "likely"), possible: called.filter((s) => inTesting(s).word === "possible") };
}

/** How sure, in plain words with the real counts. null when there is nothing measured to say. */
export function howSure(s: { code: string; in_testing?: InTesting | null }, measured = true): string | null {
  const { word, right, calls, share } = inTesting(s, measured);
  if (right === null || calls === null) return null;
  if (share === null) return calls === 0 ? "It was never called in testing, so there is nothing to judge it by." : `Too few test examples to judge it (${calls}).`;
  if (word === "likely") return `In testing, this call was right ${right} times out of ${calls}.`;
  return share < 0.5 ? `Usually a false alarm: in testing it was right ${right} ${right === 1 ? "time" : "times"} out of ${calls}.`
    : `Not reliable enough to call likely: in testing it was right ${right} times out of ${calls}.`;
}

export const wordTotals = data.overall;
