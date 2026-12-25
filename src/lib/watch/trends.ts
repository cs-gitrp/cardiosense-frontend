/**
 * All of a person's watch strips looked at together. The API's `trends` does this for one upload; the diary grows over
 * many, and lives only in this browser, so the same rules run here (trends.test.tsx holds them to the API's answer).
 *
 *   Never a rate per day: people record when they feel something, so the quiet times are missing. Counts and spans only.
 *   A strip with no date is counted, and never placed on the time line.
 *   The two readers are compared on one question, atrial fibrillation, and only where both answered it. A watch that
 *   said "inconclusive" gave no answer, and neither did CardioSense when it said "can't tell".
 */
import type { LabelKind, StripMeta } from "./types";

export const MIN_STRIPS = 2;   // one strip is a reading, not a trend

/** A reader's answer to "is this atrial fibrillation?"; null is no answer. */
export type Said = "af" | "notAf" | null;

export interface TrendPoint {
  id: string;
  /** null when the file gave no date */
  at: number | null;
  avg: number | null; min: number | null; max: number | null;
  /** extra beats on the strip, and the two kinds behind it; null when beats were found but not typed */
  extra: number | null; s: number; v: number;
  label: string | null; kind: LabelKind;
  watch: Said; ours: Said;
  /** both answered, and not alike */
  differ: boolean;
}

export interface Trends {
  /** dated strips in time order, then the undated */
  points: TrendPoint[];
  dated: (TrendPoint & { at: number })[];
  undated: number;
  from: number | null; to: number | null;
  seconds: number;
  rate: { median: number; lowest: number; highest: number } | null;
  /** strips where both readers answered; where they differ, newest first; where only the watch answered */
  compared: number;
  differ: TrendPoint[];
  watchOnly: number;
  noisy: number;
  labels: Partial<Record<LabelKind, number>>;
}

export const watchSaid = (m: Pick<StripMeta, "labelKind">): Said => (m.labelKind === "af" ? "af" : m.labelKind === "sinus" ? "notAf" : null);
export const weSaid = (m: Pick<StripMeta, "rhythm">): Said =>
  (m.rhythm.afib === "likely" ? "af" : m.rhythm.afib === "unlikely" ? "notAf" : null);

function median(v: number[]): number {
  const s = v.slice().sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function trendsOf(strips: StripMeta[]): Trends | null {
  if (strips.length < MIN_STRIPS) return null;
  const points = strips.map((m): TrendPoint => {
    const at = m.recorded ? Date.parse(m.recorded) : NaN, watch = watchSaid(m), ours = weSaid(m);
    return {
      id: m.id, at: Number.isFinite(at) ? at : null,
      avg: m.rate?.avg ?? null, min: m.rate?.min ?? null, max: m.rate?.max ?? null,
      extra: m.typed ? m.early : null, s: m.counts.S, v: m.counts.V,
      label: m.label, kind: m.labelKind, watch, ours, differ: !!watch && !!ours && watch !== ours,
    };
  }).sort((a, b) => (a.at ?? Infinity) - (b.at ?? Infinity) || 0);
  const dated = points.filter((p): p is TrendPoint & { at: number } => p.at != null);
  const rates = points.flatMap((p) => (p.avg == null ? [] : [p.avg]));
  const labels: Trends["labels"] = {};
  for (const p of points) labels[p.kind] = (labels[p.kind] ?? 0) + 1;
  return {
    points, dated, undated: points.length - dated.length,
    from: dated[0]?.at ?? null, to: dated[dated.length - 1]?.at ?? null,
    seconds: strips.reduce((n, m) => n + (m.seconds || 0), 0),
    rate: rates.length ? { median: median(rates), lowest: Math.min(...rates), highest: Math.max(...rates) } : null,
    compared: points.filter((p) => p.watch && p.ours).length,
    differ: points.filter((p) => p.differ).reverse(),
    watchOnly: points.filter((p) => p.watch && !p.ours).length,
    noisy: strips.filter((m) => m.noise === "mostly noisy").length,
    labels,
  };
}

/** Clean ticks inside lo..hi for a value axis: steps of 1, 2, 2.5, 5 or 10 times a power of ten, about n of them. */
export function ticks(lo: number, hi: number, n = 4): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

/** How much was recorded, in words a person can hold: "40 seconds", "3.5 minutes", "1.2 hours". */
export function lengthWords(seconds: number): string {
  if (seconds < 90) return `${Math.round(seconds)} seconds`;
  const h = seconds >= 5400, v = Math.round((seconds / (h ? 3600 : 60)) * 2) / 2;
  return `${v} ${h ? "hours" : "minutes"}`;
}

/** The watch's verdicts in a sentence, most common first. */
const WORD: Record<LabelKind, string> = {
  sinus: "sinus rhythm", af: "possible atrial fibrillation", high_rate: "a high heart rate", low_rate: "a low heart rate",
  poor_recording: "a poor recording", inconclusive: "inconclusive", unclassified: "unclassified", other: "something else", unknown: "nothing it named",
};
export function labelSentence(t: Trends): string {
  const parts = (Object.entries(t.labels) as [LabelKind, number][]).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${WORD[k]} on ${n}`);
  const last = parts.pop();
  return `The watch said ${parts.length ? `${parts.join(", ")} and ${last}` : last}.`;
}

const strips = (n: number) => (n === 1 ? "1 strip" : `${n} strips`);
/** How the two readers compare, counting only strips where both answered. */
export function readersSentence(t: Trends): string {
  const same = t.compared - t.differ.length;
  const main = !t.compared ? "There is no strip yet where both the watch and CardioSense gave an answer about atrial fibrillation."
    : `Both gave an answer about atrial fibrillation on ${strips(t.compared)}, and ${!t.differ.length ? (t.compared === 1 ? "they agreed" : "they agreed every time") : same ? `they agreed on ${same}` : "they disagreed"}.`;
  return t.watchOnly ? `${main} On ${t.compared ? `${t.watchOnly} more` : strips(t.watchOnly)}, the watch gave an answer and CardioSense didn’t.` : main;
}
