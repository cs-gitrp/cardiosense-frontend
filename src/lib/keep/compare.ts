/**
 * Two readings of one person, earlier and later: what changed, and only what can honestly be called a change.
 *
 * Measurements: a change is called only when it is larger than the typical error of the difference.
 *   PR, QRS, QT   the API's own per-interval uncertainty for each reading (measurements.delineation.uncertainty_ms,
 *                 the spread of the wave boundaries between beats), combined for the two readings: √(uₐ² + u_b²).
 *                 Without it on both readings (classical method, or not measured) no change is called.
 *   QTc           the same QT uncertainty carried through the rate correction (Bazett ÷ √RR, Fridericia ÷ ∛RR,
 *                 RR in seconds); the error of RR itself is left out, as it is averaged over every beat.
 *   Heart rate    the API gives no error for rate, and rate changes by several beats a minute between recordings
 *                 taken minutes apart (breathing, posture, nerves). So a change is called at 10 bpm or more: a
 *                 stated choice, set above that ordinary variation, not a measured error.
 *   Axis          no error is given, so no change is called; both values are shown.
 * Findings: likely ones that appeared or went away; any move into or out of "can't tell" is listed apart.
 */
import type { Analysis, Call, IntervalKey, Statement } from "../cardiosense/types";

export const HR_CHANGE_BPM = 10;

export type MeasureKey = "hr" | "pr" | "qrs" | "qt" | "qtcb" | "qtcf" | "axis";
export type Basis = "uncertainty" | "propagated" | "rateRule" | "none";
export type Verdict = "up" | "down" | "same" | "uncallable" | "missing";

export interface MeasureChange {
  key: MeasureKey;
  unit: "bpm" | "ms" | "°";
  a: number | null;
  b: number | null;
  diff: number | null;
  /** The size a change must exceed to be called; null when there is none. */
  threshold: number | null;
  basis: Basis;
  verdict: Verdict;
}

export interface CallMove {
  code: string;
  name: string;
  from: Call | null;
  to: Call | null;
  pa: number | null;
  pb: number | null;
}

export interface FindingsChange {
  comparable: boolean;
  /** Why findings can't be compared. */
  reason?: "notRead" | "uncalled";
  appeared: CallMove[];
  disappeared: CallMove[];
  /** Moves into or out of "can't tell". */
  unsure: CallMove[];
  /** Likely in both. */
  stayed: CallMove[];
}

export interface Comparison {
  measures: MeasureChange[];
  findings: FindingsChange;
  sameModel: boolean;
  /** True only when both were read, no likely finding came or went, and no measurement changed beyond its error. */
  nothingImportant: boolean;
}

const fin = (v: number | null | undefined): number | null => (v == null || !Number.isFinite(v) ? null : v);
const hyp = (x: number, y: number) => Math.sqrt(x * x + y * y);

function rrSeconds(a: Analysis): number | null {
  const m = a.measurements;
  const rr = fin(m.rr_ms);
  if (rr && rr > 0) return rr / 1000;
  const hr = fin(m.heart_rate_bpm);
  return hr && hr > 0 ? 60 / hr : null;
}

function uncertainty(a: Analysis, k: IntervalKey): number | null {
  const u = fin(a.measurements.delineation?.uncertainty_ms?.[k]);
  return u != null && u > 0 ? u : null;
}

function value(a: Analysis, key: MeasureKey): number | null {
  const m = a.measurements;
  if (!m?.ok) return null;
  switch (key) {
    case "hr": return fin(m.heart_rate_bpm);
    case "pr": return fin(m.pr_ms);
    case "qrs": return fin(m.qrs_ms);
    case "qt": return fin(m.qt_ms);
    case "qtcb": return fin(m.qtc_bazett_ms);
    case "qtcf": return fin(m.qtc_fridericia_ms);
    case "axis": return fin(m.qrs_axis_deg);
  }
}

/** Typical error of one reading's value, or null when none is known. */
export function readingError(a: Analysis, key: MeasureKey): number | null {
  if (key === "pr") return uncertainty(a, "pr_ms");
  if (key === "qrs") return uncertainty(a, "qrs_ms");
  if (key === "qt") return uncertainty(a, "qt_ms");
  if (key === "qtcb" || key === "qtcf") {
    const u = uncertainty(a, "qt_ms");
    const rr = rrSeconds(a);
    if (u == null || rr == null) return null;
    return key === "qtcb" ? u / Math.sqrt(rr) : u / Math.cbrt(rr);
  }
  return null;
}

const UNIT: Record<MeasureKey, MeasureChange["unit"]> = { hr: "bpm", pr: "ms", qrs: "ms", qt: "ms", qtcb: "ms", qtcf: "ms", axis: "°" };
export const MEASURE_KEYS: readonly MeasureKey[] = ["hr", "pr", "qrs", "qt", "qtcb", "qtcf", "axis"];

export function compareMeasure(a: Analysis, b: Analysis, key: MeasureKey): MeasureChange {
  const va = value(a, key), vb = value(b, key);
  const base = { key, unit: UNIT[key], a: va, b: vb };
  if (va == null || vb == null) return { ...base, diff: null, threshold: null, basis: "none", verdict: "missing" };
  const diff = vb - va;
  let threshold: number | null = null;
  let basis: Basis = "none";
  if (key === "hr") {
    threshold = HR_CHANGE_BPM;
    basis = "rateRule";
  } else if (key !== "axis") {
    const ea = readingError(a, key), eb = readingError(b, key);
    if (ea != null && eb != null) {
      threshold = hyp(ea, eb);
      basis = key === "qtcb" || key === "qtcf" ? "propagated" : "uncertainty";
    }
  }
  if (threshold == null) return { ...base, diff, threshold, basis, verdict: "uncallable" };
  const called = key === "hr" ? Math.abs(diff) >= threshold : Math.abs(diff) > threshold;
  return { ...base, diff, threshold, basis, verdict: called ? (diff > 0 ? "up" : "down") : "same" };
}

const read = (a: Analysis) => a.diagnosis.status === "ok" || a.diagnosis.status === "caution";

export function compareFindings(a: Analysis, b: Analysis): FindingsChange {
  const empty = { appeared: [], disappeared: [], unsure: [], stayed: [] };
  if (!read(a) || !read(b)) return { comparable: false, reason: "notRead", ...empty };
  const ma = new Map(a.diagnosis.statements.map((s) => [s.code, s]));
  const mb = new Map(b.diagnosis.statements.map((s) => [s.code, s]));
  const out: FindingsChange = { comparable: true, appeared: [], disappeared: [], unsure: [], stayed: [] };
  let compared = 0;
  for (const code of Array.from(new Set(Array.from(ma.keys()).concat(Array.from(mb.keys()))))) {
    const sa: Statement | undefined = ma.get(code), sb: Statement | undefined = mb.get(code);
    const from = sa?.call ?? null, to = sb?.call ?? null;
    // a statement without a call on either side (cut-offs not calibrated for that recording) can't be compared
    if ((sa && from === null) || (sb && to === null)) continue;
    compared++;
    const move: CallMove = { code, name: sb?.name ?? sa?.name ?? code, from, to, pa: sa?.probability ?? null, pb: sb?.probability ?? null };
    if (from === "likely" && to === "likely") out.stayed.push(move);
    else if (from === to) continue;
    else if (from === "can't tell" || to === "can't tell") out.unsure.push(move);
    else if (to === "likely") out.appeared.push(move);
    else if (from === "likely") out.disappeared.push(move);
  }
  if (!compared) return { comparable: false, reason: "uncalled", ...empty };
  const byP = (x: CallMove, y: CallMove) => (y.pb ?? y.pa ?? 0) - (x.pb ?? x.pa ?? 0);
  out.appeared.sort(byP);
  out.disappeared.sort((x, y) => (y.pa ?? 0) - (x.pa ?? 0));
  out.unsure.sort((x, y) => Number(y.to === "likely" || y.from === "likely") - Number(x.to === "likely" || x.from === "likely") || byP(x, y));
  return out;
}

/** `a` must be the earlier reading. */
export function compareReadings(a: Analysis, b: Analysis): Comparison {
  const measures = MEASURE_KEYS.map((k) => compareMeasure(a, b, k)).filter((m) => m.verdict !== "missing" || m.a != null || m.b != null);
  const findings = compareFindings(a, b);
  const changed = measures.some((m) => m.verdict === "up" || m.verdict === "down");
  const ma = a.diagnosis.model, mb = b.diagnosis.model;
  return {
    measures,
    findings,
    sameModel: !!ma && !!mb && ma.name === mb.name,
    nothingImportant: findings.comparable && !findings.appeared.length && !findings.disappeared.length && !changed,
  };
}
