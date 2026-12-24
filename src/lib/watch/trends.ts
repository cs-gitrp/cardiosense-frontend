/**
 * The watch strips over weeks: each strip's heart rate (average, lowest, highest) and its extra beats a minute, on one
 * time line, plus what the watch itself called them. Strips are moments the person chose to record, not a continuous
 * record, so these describe the strips, never "your heart all day"; the page says so.
 */
import type { LabelKind, StripMeta } from "./types";

export interface TrendPoint {
  id: string; at: number; day: string;
  avg: number | null; min: number | null; max: number | null;
  /** extra beats a minute, and the two kinds behind it; null when beats were found but not typed */
  extraPerMin: number | null; s: number; v: number; seconds: number;
  label: LabelKind;
}
export interface Trends { points: TrendPoint[]; from: number; to: number; labels: Partial<Record<LabelKind, number>> }

/** The time a strip was recorded (its own clock), or noon of its day when the watch gave no time. */
export function stripTime(m: Pick<StripMeta, "recorded" | "day">): number {
  const t = m.recorded ? Date.parse(m.recorded) : NaN;
  return Number.isFinite(t) ? t : Date.parse(`${m.day}T12:00:00`);
}

export function trendsOf(strips: StripMeta[]): Trends | null {
  if (strips.length < 3) return null;
  const points = strips.map((m) => ({
    id: m.id, at: stripTime(m), day: m.day,
    avg: m.rate?.avg ?? null, min: m.rate?.min ?? null, max: m.rate?.max ?? null,
    extraPerMin: m.typed && m.seconds > 0 ? ((m.counts.S + m.counts.V) / m.seconds) * 60 : null,
    s: m.counts.S, v: m.counts.V, seconds: m.seconds, label: m.labelKind,
  })).filter((p) => Number.isFinite(p.at)).sort((a, b) => a.at - b.at);
  if (points.length < 3) return null;
  const labels: Partial<Record<LabelKind, number>> = {};
  for (const p of points) labels[p.label] = (labels[p.label] ?? 0) + 1;
  return { points, from: points[0].at, to: points[points.length - 1].at, labels };
}

/** Clean ticks inside lo..hi for a value axis: steps of 1, 2, 2.5, 5 or 10 times a power of ten, about n of them. */
export function ticks(lo: number, hi: number, n = 4): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

/** The watch's verdicts in a sentence, most common first, in its own words. */
const WORD: Record<LabelKind, string> = {
  sinus: "sinus rhythm", af: "possible atrial fibrillation", high_rate: "a high heart rate", low_rate: "a low heart rate",
  poor_recording: "a poor recording", inconclusive: "inconclusive", unclassified: "unclassified", other: "something else", unknown: "nothing it named",
};
export function labelSentence(t: Trends): string {
  const parts = (Object.entries(t.labels) as [LabelKind, number][]).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${WORD[k]} on ${n}`);
  const last = parts.pop();
  return `Of ${t.points.length} strips, the watch said ${parts.length ? `${parts.join(", ")} and ${last}` : last}.`;
}
