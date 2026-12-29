/**
 * Point and ask: which wave is under a tapped point. The reading's learned wave boundaries
 * (`measurements.delineation.boundaries_ms_from_r`: P onset, QRS onset and offset, T end, in ms from each beat's R)
 * are laid on the beats found in the trace. When the reading has no boundaries, or the tap is not near a beat, the
 * answer is "" and the server says "the trace" rather than guessing.
 */
import type { Display, Measurements } from "../cardiosense/types";
import type { Wave } from "./types";

export interface Boundaries {
  p_on?: number | null;
  qrs_on: number;
  qrs_off: number;
  t_off: number;
}

export function boundariesOf(m: Measurements | null | undefined): Boundaries | null {
  const b = (m?.delineation as { boundaries_ms_from_r?: Record<string, number | null> } | undefined)?.boundaries_ms_from_r;
  if (!b) return null;
  const ok = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  if (!ok(b.qrs_on) || !ok(b.qrs_off) || !ok(b.t_off) || !(b.qrs_on < b.qrs_off && b.qrs_off < b.t_off)) return null;
  return { p_on: ok(b.p_on) && b.p_on < b.qrs_on ? b.p_on : null, qrs_on: b.qrs_on, qrs_off: b.qrs_off, t_off: b.t_off };
}

const peaksCache = new WeakMap<Display, number[]>();

/** Beat times (ms) in the trace: peaks of the summed slope over every recorded lead, one per refractory period. */
export function findBeats(d: Display, rrMs?: number | null): number[] {
  const hit = peaksCache.get(d);
  if (hit) return hit;
  const fs = d.fs;
  const n = d.signal?.length ?? 0;
  const out: number[] = [];
  if (!fs || n < 3) return out;
  const energy = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) {
    const a = d.signal[i - 1], b = d.signal[i + 1];
    let e = 0;
    for (let k = 0; k < b.length; k++) {
      const x = b[k], y = a[k];
      if (x != null && y != null && Number.isFinite(x) && Number.isFinite(y)) e += Math.abs(x - y);
    }
    energy[i] = e;
  }
  // smooth over 40 ms
  const w = Math.max(1, Math.round(0.04 * fs));
  const sm = new Float64Array(n);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    acc += energy[i];
    if (i >= w) acc -= energy[i - w];
    sm[Math.max(0, i - (w >> 1))] = acc / w;
  }
  const sorted = Array.from(sm).sort((x, y) => x - y);
  const top = sorted[Math.floor(sorted.length * 0.98)] || 0;
  if (top <= 0) return out;
  const thr = 0.35 * top;
  const gap = Math.max(0.2 * fs, rrMs && Number.isFinite(rrMs) ? 0.5 * (rrMs / 1000) * fs : 0);
  const cands: number[] = [];
  for (let i = 1; i < n - 1; i++) if (sm[i] >= thr && sm[i] >= sm[i - 1] && sm[i] > sm[i + 1]) cands.push(i);
  cands.sort((x, y) => sm[y] - sm[x]);
  const kept: number[] = [];
  for (const c of cands) if (kept.every((k) => Math.abs(k - c) >= gap)) kept.push(c);
  kept.sort((x, y) => x - y);
  for (const k of kept) out.push((k / fs) * 1000);
  peaksCache.set(d, out);
  return out;
}

/** The wave at `tMs` (ms from the start of the recording), or "" when it cannot be told. */
export function waveAt(d: Display | null | undefined, m: Measurements | null | undefined, lead: string, tMs: number): Wave {
  const b = boundariesOf(m);
  if (!d || !b || !Number.isFinite(tMs)) return "";
  const li = d.leads.indexOf(lead);
  const i = Math.round((tMs / 1000) * d.fs);
  if (li >= 0) {
    const v = d.signal[i]?.[li];
    if (v == null || !Number.isFinite(v)) return "";
  }
  const beats = findBeats(d, m?.rr_usual_ms ?? m?.rr_ms);
  if (!beats.length) return "";
  const start = (b.p_on ?? b.qrs_on - 160) - 40;
  // a beat found in the trace sits at the middle of its QRS (the steepest part); the boundaries count from the
  // median beat's R, so line the two up by the QRS middle rather than assume the same R
  const mid = (b.qrs_on + b.qrs_off) / 2;
  const relOf = (peak: number) => tMs - peak + mid;
  // the beat whose window holds the tap; if two do, the nearer QRS
  let best: number | null = null;
  for (const r of beats) {
    const rel = relOf(r);
    if (rel >= start && rel <= b.t_off + 40 && (best == null || Math.abs(rel - mid) < Math.abs(relOf(best) - mid))) best = r;
  }
  if (best == null) {
    // between beats: only when a beat on each side is near enough that we know where we are
    const before = beats.filter((r) => r < tMs).pop();
    const after = beats.find((r) => r > tMs);
    return before != null && after != null && after - before < 2500 ? "between" : "";
  }
  const rel = relOf(best);
  if (rel < b.qrs_on) {
    if (b.p_on == null) return "PR";
    const pEnd = b.p_on + Math.min(120, (b.qrs_on - b.p_on) * 0.65);
    return rel < b.p_on ? "between" : rel < pEnd ? "P" : "PR";
  }
  if (rel <= b.qrs_off) return "QRS";
  if (rel < b.qrs_off + 0.35 * (b.t_off - b.qrs_off)) return "ST";
  if (rel <= b.t_off) return "T";
  return "between";
}
