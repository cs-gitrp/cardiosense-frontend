/**
 * Caliper maths: two points on the paper to an interval (ms), an amplitude
 * difference (mV) and the rate that interval would mean (bpm).
 */
import { panelAt, paperXToTime, mmToMv, type PaperLayout } from "./geometry";
import type { PaperPoint } from "./types";

export interface CaliperMeasure {
  /** |t(b) - t(a)| in milliseconds. */
  dtMs: number;
  /** Amplitude of b relative to a, in mV (positive = b is higher on the paper). */
  dMv: number;
  /** 60000 / dt, or null when the interval is too short (< 100 ms) to mean a rate. */
  bpm: number | null;
}

export const MIN_RATE_INTERVAL_MS = 100;

export function measureCaliper(layout: PaperLayout<unknown>, a: PaperPoint, b: PaperPoint): CaliperMeasure {
  const dtMs = Math.abs(paperXToTime(layout, b.xMm) - paperXToTime(layout, a.xMm)) * 1000;
  const dMv = mmToMv(a.yMm - b.yMm, layout.gain);
  const bpm = dtMs >= MIN_RATE_INTERVAL_MS - 1e-6 ? 60000 / dtMs : null;
  return { dtMs, dMv: dMv === 0 ? 0 : dMv, bpm };
}

/** Label of the lead the caliper started on, if any. */
export function caliperLeadLabel<S extends { label: string }>(layout: PaperLayout<S>, a: PaperPoint): string | null {
  return panelAt(layout, a)?.slot.label ?? null;
}

export const formatMs = (ms: number) => `${Math.round(ms)} ms`;
export function formatMv(mv: number, signed = false): string {
  const r = Math.round(mv * 100) / 100;
  const v = Object.is(r, -0) ? 0 : r;
  const s = v.toFixed(2);
  return `${signed && v > 0 ? "+" : ""}${s.replace("-", "−")} mV`;
}
export const formatSeconds = (s: number) => `${s.toFixed(3)} s`;
export const formatBpm = (bpm: number | null) => (bpm === null ? "—" : `${Math.round(bpm)} bpm`);

// ── Snapping to our wave edges, and comparing with our numbers ──────────────────────────────────────────────────────

export type EdgeKind = "p_on" | "qrs_on" | "qrs_off" | "t_end";
/** One of our wave edges on the record's time axis (seconds), on beat number `beat` of the recording. */
export interface Edge { t: number; kind: EdgeKind; beat: number }
export type IntervalKey = "pr" | "qrs" | "qt" | "rr";
/** What the viewer can snap to and compare with. `ours` holds only numbers the reading stands by (none it doubts). */
export interface CaliperReference { edges: Edge[]; ours: Partial<Record<IntervalKey, number>>; rrMs: number | null }

export const EDGE_NAME: Record<EdgeKind, string> = { p_on: "P start", qrs_on: "QRS start", qrs_off: "QRS end", t_end: "T end" };
export const INTERVAL_NAME: Record<IntervalKey, string> = { pr: "PR interval", qrs: "QRS", qt: "QT interval", rr: "beat-to-beat (RR)" };
/** How close a caliper end must come to an edge to snap: SNAP_PX on screen, but never more than SNAP_MAX_MS of record
 *  time (at the zoomed-out view a pixel is several ms, and a generous radius would grab the wrong edge). */
export const SNAP_PX = 12;
export const SNAP_MAX_MS = 30;
export const snapTolMm = (pxPerMm: number, speed: number) => Math.min(SNAP_PX / pxPerMm, (SNAP_MAX_MS / 1000) * speed);

/** The nearest edge within `tolMm` of the point on the paper, on the same page, moved onto it; null when none is near. */
export function snapToEdge(layout: PaperLayout<unknown>, pt: PaperPoint, edges: readonly Edge[], tolMm: number): { pt: PaperPoint; edge: Edge } | null {
  if (!edges.length) return null;
  const pages = layout.pages;
  let page = pages[0];
  for (const p of pages) if (pt.xMm >= p.xMm) page = p;
  if (!page) return null;
  const t = paperXToTime(layout, pt.xMm), tol = tolMm / layout.speed;
  let best: Edge | null = null;
  for (const e of edges) if (e.t >= page.t0 && e.t < page.t1 && Math.abs(e.t - t) <= tol && (!best || Math.abs(e.t - t) < Math.abs(best.t - t))) best = e;
  if (!best) return null;
  return { pt: { ...pt, xMm: page.contentXmm + (best.t - page.t0) * layout.speed }, edge: best };
}

/** Which of our intervals two edges span: PR, QRS and QT within one beat; the same edge on two neighbouring beats is
 *  one RR. Anything else (across beats, or two unrelated edges) is not one of ours. */
export function intervalOf(a: Edge, b: Edge): IntervalKey | null {
  const [x, y] = a.t <= b.t ? [a, b] : [b, a];
  if (x.kind === y.kind) return y.beat - x.beat === 1 ? "rr" : null;
  if (x.beat !== y.beat) return null;
  if (x.kind === "p_on" && y.kind === "qrs_on") return "pr";
  if (x.kind === "qrs_on" && y.kind === "qrs_off") return "qrs";
  if (x.kind === "qrs_on" && y.kind === "t_end") return "qt";
  return null;
}

export type QtcFormula = "bazett" | "fridericia" | "framingham" | "hodges";
export const QTC_NAME: Record<QtcFormula, string> = { bazett: "Bazett", fridericia: "Fridericia", framingham: "Framingham", hodges: "Hodges" };
/** QT corrected for heart rate (both in ms). Bazett QT/√RR; Fridericia QT/∛RR; Framingham QT + 154(1 − RR); Hodges
 *  QT + 1.75(HR − 60); RR in seconds, HR in bpm (Rautaharju et al., AHA/ACCF/HRS 2009 Part IV). */
export function qtc(qtMs: number, rrMs: number, f: QtcFormula): number {
  const rr = rrMs / 1000;
  switch (f) {
    case "bazett": return qtMs / Math.sqrt(rr);
    case "fridericia": return qtMs / Math.cbrt(rr);
    case "framingham": return qtMs + 154 * (1 - rr);
    case "hodges": return qtMs + 1.75 * (60 / rr - 60);
  }
}

export interface Comparison { a: Edge | null; b: Edge | null; iv: IntervalKey | null; ours: number | null; diffMs: number | null; exact: boolean }
/** How far (ms) a caliper end may sit from one of our edges and still be read as measuring it. */
export const NEAR_MS = 40;

/** The edges nearest the caliper's ends (within NEAR_MS), the interval they span, and ours to compare with. `exact`
 *  when both ends sit on our edges (snapped): then the caliper is showing our edges, not a measurement of its own. */
export function compareCaliper(layout: PaperLayout<unknown>, a: PaperPoint, b: PaperPoint, ref: CaliperReference | null | undefined): Comparison | null {
  if (!ref) return null;
  const near = NEAR_MS / 1000 * layout.speed;
  const on = (p: PaperPoint) => snapToEdge(layout, p, ref.edges, near);
  const sa = on(a), sb = on(b);
  if (!sa && !sb) return null;
  const ea = sa?.edge ?? null, eb = sb?.edge ?? null;
  const iv = ea && eb && ea !== eb ? intervalOf(ea, eb) : null;
  const ours = iv ? ref.ours[iv] ?? null : null;
  const exact = !!sa && !!sb && Math.abs(sa.pt.xMm - a.xMm) < 0.02 && Math.abs(sb.pt.xMm - b.xMm) < 0.02;
  return { a: ea, b: eb, iv, ours, diffMs: ours != null ? measureCaliper(layout, a, b).dtMs - ours : null, exact };
}

/** The comparison in words, for the readout and for screen readers. */
export function comparisonWords(c: Comparison): string {
  const ends = [c.a, c.b].filter((e): e is Edge => !!e).sort((x, y) => x.t - y.t).map((e) => EDGE_NAME[e.kind]);
  if (ends.length < 2 || !c.iv) return ends.length === 2 ? "Near two of our edges that don't make one of our intervals." : `One end near our ${ends[0]}.`;
  const name = INTERVAL_NAME[c.iv];
  if (c.ours == null || c.diffMs == null) return `${c.exact ? "On" : "Near"} our ${ends[0]} and ${ends[1]}: the ${name}. The reading gives no number for it to compare.`;
  if (c.exact) return `On our ${ends[0]} and ${ends[1]}: the ${name} as we measured it, ${Math.round(c.ours)} ms on the typical beat. Turn snapping off to measure it yourself.`;
  const d = Math.round(c.diffMs);
  const how = d === 0 ? "the same as ours" : `${Math.abs(d)} ms ${d > 0 ? "longer" : "shorter"} than ours`;
  return `Near our ${ends[0]} and ${ends[1]}: the ${name}. Ours, from the typical beat: ${Math.round(c.ours)} ms; yours is ${how}.`;
}

export type WaveKind = "p" | "qrs" | "stt";
export const WAVE_NAME: Record<WaveKind, string> = { p: "P wave and PR segment", qrs: "QRS", stt: "ST segment and T wave" };
export interface WaveSpan { kind: WaveKind; from: number; to: number; beat: number }

/** Which of our waves the record time `t` falls in, on the beat it belongs to: P start to QRS start, the QRS, or QRS end to
 *  T end. Null between beats, on beats we left out, or where we have no edge. */
export function waveAt(edges: readonly Edge[], t: number): WaveSpan | null {
  const byBeat = new Map<number, Partial<Record<EdgeKind, number>>>();
  for (const e of edges) byBeat.set(e.beat, { ...byBeat.get(e.beat), [e.kind]: e.t });
  for (const [beat, b] of Array.from(byBeat.entries())) {
    if (b.qrs_on == null || b.qrs_off == null) continue;
    if (b.p_on != null && t >= b.p_on && t < b.qrs_on) return { kind: "p", from: b.p_on, to: b.qrs_on, beat };
    if (t >= b.qrs_on && t <= b.qrs_off) return { kind: "qrs", from: b.qrs_on, to: b.qrs_off, beat };
    if (b.t_end != null && t > b.qrs_off && t <= b.t_end) return { kind: "stt", from: b.qrs_off, to: b.t_end, beat };
  }
  return null;
}
