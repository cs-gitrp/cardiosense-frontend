/**
 * The heart's electrical direction in 3D (a vectorcardiogram), reconstructed from the 12-lead ECG with the Kors
 * regression matrix:
 *
 *   Kors JA, van Herpen G, Sittig AC, van Bemmel JH. Reconstruction of the Frank vectorcardiogram from standard
 *   electrocardiographic leads: diagnostic comparison of different methods. Eur Heart J. 1990;11(12):1083-1092.
 *
 * Coefficients for leads I, II, V1-V6 (the same table as the PhysioNet GEH reference implementation, ODC-By).
 * Frank axes: X towards the patient's left, Y towards the feet, Z towards the back.
 */
import type { BeatTimings, LeadMap, MedianBeat } from "./signal";
import { sampleAt } from "./signal";

export const KORS_LEADS = ["I", "II", "V1", "V2", "V3", "V4", "V5", "V6"] as const;
export type KorsLead = (typeof KORS_LEADS)[number];

export const KORS: Record<"X" | "Y" | "Z", readonly number[]> = {
  //   I      II     V1     V2     V3     V4     V5     V6
  X: [0.38, -0.07, -0.13, 0.05, -0.01, 0.14, 0.06, 0.54],
  Y: [-0.07, 0.93, 0.06, -0.02, -0.05, 0.06, -0.17, 0.13],
  Z: [0.11, -0.23, -0.43, -0.06, -0.14, -0.2, -0.11, 0.31],
};

export type Vec3 = [number, number, number];

/** One instant: eight lead voltages to X, Y, Z. */
export function korsVector(v: Record<KorsLead, number>): Vec3 {
  const row = (c: readonly number[]) => KORS_LEADS.reduce((s, l, i) => s + c[i] * v[l], 0);
  return [row(KORS.X), row(KORS.Y), row(KORS.Z)];
}

export type LoopMode = "3d" | "frontal";

export interface Vcg {
  /** "3d": the Kors reconstruction. "frontal": no chest leads, so only the frontal plane, from leads I and II. */
  mode: LoopMode;
  x: Float64Array;
  y: Float64Array;
  z: Float64Array;
}

/**
 * The median beat as a 3D loop. Needs leads I and II; without all six chest leads it falls back to the frontal plane
 * from the limb leads (X = I, Y = (2·II − I)/√3, the hexaxial projection), with Z = 0.
 */
export function vcgFromMedian(mb: MedianBeat): Vcg | null {
  const L: LeadMap = mb.leads;
  if (!L.I || !L.II) return null;
  const n = mb.len;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const z = new Float64Array(n);
  if (KORS_LEADS.every((l) => L[l])) {
    const cols = KORS_LEADS.map((l) => L[l] as Float64Array);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 8; k++) {
        const v = cols[k][i];
        x[i] += KORS.X[k] * v;
        y[i] += KORS.Y[k] * v;
        z[i] += KORS.Z[k] * v;
      }
    }
    return { mode: "3d", x, y, z };
  }
  for (let i = 0; i < n; i++) {
    x[i] = L.I[i];
    y[i] = (2 * L.II[i] - L.I[i]) / Math.sqrt(3);
  }
  return { mode: "frontal", x, y, z };
}

/** Mean vector (area / duration) over a window in ms from R. */
export function meanVector(v: Vcg, mb: MedianBeat, fromMs: number, toMs: number): Vec3 {
  const a = sampleAt(mb, fromMs);
  const b = sampleAt(mb, toMs);
  const out: Vec3 = [0, 0, 0];
  for (let i = a; i <= b; i++) { out[0] += v.x[i]; out[1] += v.y[i]; out[2] += v.z[i]; }
  const k = b - a + 1;
  return [out[0] / k, out[1] / k, out[2] / k];
}

/** Frontal-plane angle in degrees, hexaxial convention: 0° = towards the left arm, +90° = towards the feet. */
export function frontalAngle(v: Vec3): number {
  return (Math.atan2(v[1], v[0]) * 180) / Math.PI;
}

export const norm3 = (v: Vec3) => Math.hypot(v[0], v[1], v[2]);

/** Angle between two vectors, degrees (0-180). */
export function angleBetween(a: Vec3, b: Vec3): number {
  const d = norm3(a) * norm3(b);
  if (!d) return NaN;
  const c = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / d;
  return (Math.acos(Math.min(1, Math.max(-1, c))) * 180) / Math.PI;
}

/** Smallest difference between two angles, degrees (0-180). */
export function angleDiff(a: number, b: number): number {
  const d = Math.abs(((a - b) % 360) + 360) % 360;
  return d > 180 ? 360 - d : d;
}

export interface LoopSummary {
  mode: LoopMode;
  qrsVector: Vec3;
  tVector: Vec3;
  /** Frontal angle of the loop's mean QRS vector (Kors X and Y). */
  qrsAxisDeg: number;
  /**
   * The 12-lead frontal QRS axis, the way ECG machines report it: net QRS area in aVF against lead I, each levelled
   * at QRS onset (aVF = II − I/2 by Einthoven). This is the number to compare with a report's "axis".
   */
  limbAxisDeg: number | null;
  tAxisDeg: number;
  /** Spatial angle between the mean QRS and T vectors (3D only). */
  qrsTAngleDeg: number | null;
  /** Largest QRS vector length, mV. */
  qrsPeakMv: number;
}

export function summarizeLoop(v: Vcg, mb: MedianBeat, t: BeatTimings): LoopSummary {
  const qrsVector = meanVector(v, mb, t.qrsOn, t.qrsOff);
  const tVector = meanVector(v, mb, t.tOn, t.tOff);
  let peak = 0;
  for (let i = sampleAt(mb, t.qrsOn); i <= sampleAt(mb, t.qrsOff); i++) peak = Math.max(peak, Math.hypot(v.x[i], v.y[i], v.z[i]));
  const on = sampleAt(mb, t.qrsOn);
  const off = sampleAt(mb, t.qrsOff);
  const area = (x: Float64Array | undefined) => {
    if (!x) return NaN;
    let q = 0;
    for (let i = on; i <= off; i++) q += x[i] - x[on];
    return q;
  };
  const aI = area(mb.leads.I);
  const aVF = area(mb.leads.II) - aI / 2;
  const limbAxisDeg = Number.isFinite(aI) && Number.isFinite(aVF) && (aI || aVF) ? (Math.atan2(aVF, aI) * 180) / Math.PI : null;
  return {
    mode: v.mode,
    limbAxisDeg,
    qrsVector,
    tVector,
    qrsAxisDeg: frontalAngle(qrsVector),
    tAxisDeg: frontalAngle(tVector),
    qrsTAngleDeg: v.mode === "3d" ? angleBetween(qrsVector, tVector) : null,
    qrsPeakMv: peak,
  };
}

/** Where a frontal axis falls, by the usual bands. */
export type AxisBand = "normal" | "left" | "right" | "extreme";
export function axisBand(deg: number): AxisBand {
  const a = ((deg + 180) % 360 + 360) % 360 - 180; // -180..180
  if (a >= -30 && a <= 90) return "normal";
  if (a < -30 && a >= -90) return "left";
  if (a > 90 && a <= 180) return "right";
  return "extreme";
}
