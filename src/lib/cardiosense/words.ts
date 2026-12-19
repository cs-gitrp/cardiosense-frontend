/** "Likely" or "possible": the word a finding's "likely" call has earned.
 *
 * A "likely" call limits false alarms per ECG, so for a rare finding most of them can still be wrong (third-degree block:
 * right 1 time in 19). A finding keeps the word "likely" only if at least half of those calls were right on calibration
 * ECGs; the rest say "possible". The call itself never changes. Readings since 19 Dec 2026 carry this (`in_testing`);
 * saved, offline and older ones get it from the same results file, so a finding has one word on every page. */
import data from "./call-words.json";
import { testingLine } from "./reading";
import type { Call, Statement } from "./types";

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

/** How sure, in the same words as the reading page, from the reading or the stored table. null when not measured. */
export function howSure(s: { code: string; in_testing?: InTesting | null }, measured = true): string | null {
  return testingLine({ in_testing: inTesting(s, measured) } as Statement);
}

/** Whether the counts apply: they were measured on full 12-lead readings by the full models. */
export function fullyMeasured(d: { leads?: { scenario: string } | null; model?: { name: string } | null }): boolean {
  return d.leads?.scenario === "full" && /^ptbxl71-combined/.test(d.model?.name ?? "");
}

export const wordTotals = data.overall;
