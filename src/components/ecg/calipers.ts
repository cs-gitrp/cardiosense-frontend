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
