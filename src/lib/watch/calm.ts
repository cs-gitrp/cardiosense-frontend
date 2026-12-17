/**
 * Calm by design: people re-record until the watch says "normal" (one woman took 916 ECGs in a year). When strips
 * come close together and say the same thing, the diary says so side by side, and coaches "record once more, then
 * stop". The rule, stated on the screen too:
 *
 *   A run       strips each recorded within RUN_MINUTES (60) of the one before.
 *   No change   the same watch label, a heart rate within HR_CHANGE_BPM (10 bpm, the compare page's rule), and an
 *               early-beat count whose difference is within chance: |a − b| ≤ 2·√(a + b) (counts of rare events
 *               vary about as much as their square root; twice that covers about 95%).
 *   Advice      the 2nd strip of a run with no change: "you may record once more, then stop".
 *               the 3rd or later with no change: "stop for now: more strips won't tell you more".
 */
import { HR_CHANGE_BPM } from "../keep/compare";
import { stripMoment } from "./strip";
import type { StripMeta } from "./types";

export const RUN_MINUTES = 60;

export type Shift = "same" | "up" | "down" | "changed" | "missing";

export interface StripChange {
  label: Shift;
  rate: Shift;
  early: Shift;
  /** The early-beat difference a change must pass: 2·√(a + b). */
  earlyLimit: number;
  rateDiff: number | null;
  earlyDiff: number;
  unchanged: boolean;
}

/** `a` earlier, `b` later. */
export function stripChange(a: StripMeta, b: StripMeta): StripChange {
  const label: Shift = a.labelKind === b.labelKind ? "same" : "changed";
  let rate: Shift = "missing";
  let rateDiff: number | null = null;
  if (a.rate && b.rate) {
    rateDiff = b.rate.avg - a.rate.avg;
    rate = Math.abs(rateDiff) >= HR_CHANGE_BPM ? (rateDiff > 0 ? "up" : "down") : "same";
  }
  const earlyDiff = b.early - a.early;
  const earlyLimit = 2 * Math.sqrt(a.early + b.early);
  const early: Shift = Math.abs(earlyDiff) > earlyLimit ? (earlyDiff > 0 ? "up" : "down") : "same";
  return { label, rate, early, earlyLimit, rateDiff, earlyDiff, unchanged: label === "same" && rate !== "up" && rate !== "down" && early === "same" };
}

export type Advice = "onceMore" | "stop" | null;

export interface Calm {
  previous: StripMeta | null;
  change: StripChange | null;
  /** This strip's place in its run (1 = first or alone). */
  position: number;
  /** Minutes from the run's first strip to this one. */
  minutes: number;
  advice: Advice;
}

/** The calm reading for one strip among one person's strips (any order). */
export function calmFor(strips: StripMeta[], id: string): Calm {
  const list = strips.slice().sort((x, y) => stripMoment(x) - stripMoment(y));
  const i = list.findIndex((s) => s.id === id);
  const none: Calm = { previous: null, change: null, position: 1, minutes: 0, advice: null };
  if (i < 0) return none;
  let start = i;
  while (start > 0 && stripMoment(list[start]) - stripMoment(list[start - 1]) <= RUN_MINUTES * 60_000) start--;
  const position = i - start + 1;
  if (position === 1) return none;
  const previous = list[i - 1];
  const change = stripChange(previous, list[i]);
  const minutes = Math.round((stripMoment(list[i]) - stripMoment(list[start])) / 60_000);
  const advice: Advice = !change.unchanged ? null : position === 2 ? "onceMore" : "stop";
  return { previous, change, position, minutes, advice };
}

/** The diary's banner: the calm reading of the person's latest strip, when it has advice. */
export function latestCalm(strips: StripMeta[]): (Calm & { latest: StripMeta }) | null {
  if (!strips.length) return null;
  const latest = strips.reduce((a, b) => (stripMoment(b) > stripMoment(a) ? b : a));
  const c = calmFor(strips, latest.id);
  return c.advice ? { ...c, latest } : null;
}
