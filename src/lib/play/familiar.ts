/**
 * The familiarity check: does the generated trace still look like a real ECG?
 *
 * The rule, stated in full on the page:
 *   1. Each setting must lie inside what 99% of real recordings show: between the 0.5th and 99.5th percentile of the
 *      GE 12SL measurements PTB-XL+ publishes for all 21,799 PTB-XL ECGs (ptbxl-ranges.json, made by
 *      scripts/play-ranges.py): heart rate, PR (when there are P waves), QRS width, QT, QTc, frontal axis, and the
 *      largest ST elevation and depression across the 12 leads.
 *   2. The T wave must end before the next beat starts (QT plus 50 ms shorter than the shortest beat-to-beat gap).
 * Outside that, the model is reading something unlike anything it was trained or tested on, and its output says
 * nothing about real hearts. The rule is about the settings, not the model's output, so it cannot be fooled by the
 * model being confidently wrong.
 */
import { clampParams, qtcOf, stExtremes, type PlayParams } from "./generator";
import rangesJson from "./ptbxl-ranges.json";

export const RANGES = rangesJson as unknown as {
  source: string;
  percentiles: [number, number];
  ranges: Record<"hr_bpm" | "pr_ms" | "qrs_ms" | "qt_ms" | "qtc_ms" | "axis_deg" | "st_max_elevation_mv" | "st_max_depression_mv", { lo: number; hi: number; median: number; n: number }>;
};

export type UnfamiliarKey = "hr" | "pr" | "qrs" | "qt" | "qtc" | "axis" | "stUp" | "stDown" | "overlap";

export interface Unfamiliar {
  key: UnfamiliarKey;
  value: number;
  /** The real-ECG range it left (for overlap: the room left before the next beat, ms). */
  lo: number;
  hi: number;
}

const R = RANGES.ranges;
/** Shortest gap between beats as a share of the average, per rhythm (generator.ts schedule). */
const SHORTEST_GAP = { sinus: 0.975, af: 0.62, early: 0.62 } as const;

export function familiarity(params: PlayParams): { familiar: boolean; reasons: Unfamiliar[] } {
  const p = clampParams(params);
  const out: Unfamiliar[] = [];
  const check = (key: UnfamiliarKey, value: number, r: { lo: number; hi: number }) => {
    if (value < r.lo || value > r.hi) out.push({ key, value, lo: r.lo, hi: r.hi });
  };
  check("hr", p.hr, R.hr_bpm);
  if (p.rhythm !== "af") check("pr", p.pr, R.pr_ms);
  check("qrs", p.qrs, R.qrs_ms);
  check("qt", p.qt, R.qt_ms);
  check("qtc", Math.round(qtcOf(p)), R.qtc_ms);
  check("axis", p.axis, R.axis_deg);
  const st = stExtremes(p);
  if (st.up > R.st_max_elevation_mv.hi) out.push({ key: "stUp", value: st.up, lo: 0, hi: R.st_max_elevation_mv.hi });
  if (st.down < R.st_max_depression_mv.lo) out.push({ key: "stDown", value: st.down, lo: R.st_max_depression_mv.lo, hi: 0 });
  const gap = (60000 / p.hr) * SHORTEST_GAP[p.rhythm];
  if (p.qt + 50 > gap) out.push({ key: "overlap", value: p.qt, lo: 0, hi: Math.round(gap - 50) });
  return { familiar: out.length === 0, reasons: out };
}
