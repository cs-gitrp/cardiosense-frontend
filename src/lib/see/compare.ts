/**
 * Two beats, one on top of the other: any one beat of the recording, cut and levelled exactly as the typical (median)
 * beat's beats are (medianBeat in signal.ts), so the two can be laid over each other lined up on R. Nothing is scored
 * or marked: the rhythm's own flags (early, a different shape) are what the page says about a beat.
 */
import type { Lead, LeadSet, MedianBeat, Rhythm } from "./signal";

/** One beat of `lead`, from `pre` samples before R to `post` after, levelled at 70-90 ms before R; null when it runs
 *  off either end of the recording or has missing samples. */
export function beatCut(set: LeadSet, mb: MedianBeat, sample: number, lead: Lead): Float64Array | null {
  const x = set.leads[lead];
  if (!x) return null;
  const post = mb.len - 1 - mb.pre;
  if (sample - mb.pre < 0 || sample + post >= set.n) return null;
  const s = x.slice(sample - mb.pre, sample + post + 1);
  const from = mb.pre - Math.round(0.09 * set.fs), to = mb.pre - Math.round(0.07 * set.fs);
  let lvl = 0;
  for (let i = from; i <= to; i++) lvl += s[i];
  lvl /= to - from + 1;
  for (let i = 0; i < s.length; i++) {
    if (!Number.isFinite(s[i])) return null;
    s[i] -= lvl;
  }
  return s;
}

/** Whether beat i can be cut whole (it does not run off either end). */
export const cuttable = (set: LeadSet, mb: MedianBeat, rhythm: Rhythm, i: number) => {
  const b = rhythm.beats[i];
  return !!b && b.sample - mb.pre >= 0 && b.sample + (mb.len - 1 - mb.pre) < set.n;
};

/** The beat to show first: the first whole beat that came early or looks different, else the middle whole beat. */
export function firstBeat(set: LeadSet, mb: MedianBeat, rhythm: Rhythm): { index: number; flagged: boolean } | null {
  const whole = rhythm.beats.map((_, i) => i).filter((i) => cuttable(set, mb, rhythm, i));
  if (!whole.length) return null;
  const odd = whole.find((i) => rhythm.beats[i].early || rhythm.beats[i].shape === "different");
  return odd != null ? { index: odd, flagged: true } : { index: whole[Math.floor(whole.length / 2)], flagged: false };
}

/** What can be said about beat i, from the rhythm's own measurements. */
export function aboutBeat(rhythm: Rhythm, i: number): string {
  const b = rhythm.beats[i], n = rhythm.beats.length;
  const parts: string[] = [`Beat ${i + 1} of ${n}`];
  if (b.rrBefore != null && rhythm.rrMedian != null) {
    parts.push(`came ${b.rrBefore.toFixed(2)} s after the one before, where your usual gap is ${rhythm.rrMedian.toFixed(2)} s${b.early ? ": it came early" : ""}`);
  } else parts.push("is the first in the recording, so there is no gap before it to measure");
  const shape = b.shape === "different" ? "Its shape differs from your typical beat." : "Its shape matches your typical beat.";
  return `${parts.join(" ")}. ${shape}`;
}
