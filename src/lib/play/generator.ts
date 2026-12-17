/**
 * The playground's ECG generator: a teaching model, not a physiological simulator.
 *
 * How it works. One beat is the heart's electrical vector (a vectorcardiogram, Frank axes: X left, Y feet, Z back)
 * drawn as a sum of smooth bumps ("lobes"): two for the P wave (right then left atrium), three for a normal QRS
 * (septum, main left-ventricular push, late basal forces), one asymmetric bump for the T wave, and a flat ST shift
 * between them. The sliders move and stretch those bumps; a bundle branch delay adds a late right-ventricular bump
 * (right) or replaces the QRS with a slow, notched leftward one (left), and turns the T wave against it. The vector is
 * projected to the 12 leads with the Dower matrix (dower.ts), beats are laid out by the rhythm, and a little
 * recording noise is added (white noise, slow baseline wander, mains hum when the rate can carry it).
 *
 * Its limits, said plainly:
 *   - The shapes are hand-made to look like textbook ECGs. No ion channels, no torso model, no cell-level physiology:
 *     a QRS gets wide because the slider says so, not because a simulated wavefront slows down.
 *   - Intervals are set directly. QT does not follow heart rate on its own (the page shows QTc so you can see it).
 *   - The irregular rhythm is AF-like only on paper: random beat spacing, no P waves, small fibrillatory waves.
 *     Early beats are ventricular (wide, no P, a pause after).
 *   - The ST shift has one fixed direction (up in most leads for a positive value), not the territory of an artery.
 *   - Every beat of a rhythm has the same shape (apart from the early beats); real hearts vary beat to beat.
 *   - The axis slider turns the QRS so its net area in I and aVF points where it says. With a right bundle delay the
 *     late right-ventricular forces keep their own direction and only the rest turns.
 * It exists so you can watch what each number does to a trace and how a real model, trained on real ECGs, reacts.
 */
import { LEADS_12, toEight, twelveFromEight, vectorFromEight, type Lead12, type Vec3 } from "./dower";

export type Rhythm = "sinus" | "af" | "early";
export type Bundle = "none" | "right" | "left";

export interface PlayParams {
  /** Heart rate, beats per minute. */
  hr: number;
  /** PR interval, ms: P onset to QRS onset. Ignored without P waves (AF-like). */
  pr: number;
  /** QRS width, ms. */
  qrs: number;
  /** QT interval, ms: QRS onset to T end. */
  qt: number;
  /** ST shift, mV along a fixed direction (positive: up in most leads). */
  st: number;
  /** Frontal QRS axis, degrees (0 = towards the left arm, +90 = towards the feet). */
  axis: number;
  rhythm: Rhythm;
  /** Which bundle branch is slow when the QRS is wider than about 100 ms. */
  bundle: Bundle;
}

export const DEFAULTS: PlayParams = { hr: 70, pr: 160, qrs: 92, qt: 390, st: 0, axis: 50, rhythm: "sinus", bundle: "right" };

/** Slider ranges: [min, max, step]. Wider than real ECGs on purpose, so the familiarity check has something to say. */
export const LIMITS: Record<"hr" | "pr" | "qrs" | "qt" | "st" | "axis", [number, number, number]> = {
  hr: [30, 200, 1],
  pr: [80, 400, 2],
  qrs: [60, 220, 2],
  qt: [240, 640, 2],
  st: [-0.5, 0.5, 0.01],
  axis: [-120, 180, 5],
};

export function clampParams(p: PlayParams): PlayParams {
  const c = (k: keyof typeof LIMITS) => Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], Number.isFinite(p[k]) ? p[k] : DEFAULTS[k]));
  return { ...p, hr: c("hr"), pr: c("pr"), qrs: c("qrs"), qt: c("qt"), st: c("st"), axis: c("axis") };
}

/** Bazett's corrected QT, ms. */
export const qtcOf = (p: Pick<PlayParams, "qt" | "hr">) => p.qt / Math.sqrt(60 / p.hr);

// ------------------------------------------------------------------------------------------------ one beat

/** A bump in the heart vector: centre t (ms from QRS onset), widths before and after the centre, peak vector (mV). */
interface Lobe { t: number; sl: number; sr: number; v: Vec3 }

export interface BeatShape {
  lobes: Lobe[];
  /** ST shift: on at the J point, gone by `off`, along v (mV). */
  st: { on: number; peak: number; off: number; v: Vec3 } | null;
  /** The window this beat draws in, ms from its QRS onset. */
  from: number;
  to: number;
  /** The true boundaries, ms from QRS onset (P is null without P waves). */
  pOn: number | null;
  qrsOff: number;
  tOff: number;
}

const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const unit = (a: Vec3): Vec3 => scale(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));
const smooth = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
/** Turn a vector in the frontal plane by deg (positive: towards the feet, as the axis is measured). */
function rotate(v: Vec3, deg: number): Vec3 {
  const a = (deg * Math.PI) / 180;
  return [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
}
const sym = (t: number, s: number, v: Vec3): Lobe => ({ t, sl: s, sr: s, v });

// Hand-set shapes (mV, Frank axes). A lobe reaches 4.4% of its peak at 2.5 widths from its centre: that is where the
// generator puts each wave's edges, and where a simple threshold detector finds them again (generator.test.ts).
const P1: Vec3 = [0.03, 0.1, -0.035]; // right atrium: down, a little forward
const P2: Vec3 = [0.075, 0.05, 0.03]; // left atrium: leftward, a little back
const SEPTAL: Vec3 = [-0.12, 0.045, -0.18]; // septum, left to right and forward: small q in I and V6, small r in V1
const MAIN: Vec3 = [0.85, 0.95, 0.45]; // left ventricle: left, down, back
const TERMINAL: Vec3 = [-0.3, -0.25, 0.45]; // late basal forces: up and back
const RV_LATE: Vec3 = [-0.7, -0.15, -0.6]; // a late right ventricle (right bundle delay): right and forward, R' in V1
const L_SEPTAL: Vec3 = [0.2, 0.05, 0.15]; // septum activated from the left side (left bundle delay): no q in I and V6
const L_MAIN1: Vec3 = [1.3, 0.22, 0.95];
const L_MAIN2: Vec3 = [1.15, 0.4, 0.8];
const T_NORMAL: Vec3 = [0.32, 0.25, -0.2];
const ST_DIR: Vec3 = unit([0.55, 0.55, -0.63]);
const PVC: Lobe[] = [sym(45, 22, [-0.6, -0.95, -0.75]), sym(105, 18, [-0.08, -0.4, 0.25])];
const PVC_T: Lobe = { t: 330, sl: 60, sr: 42, v: [0.32, 0.5, 0.3] };
const ROOT_2PI = Math.sqrt(2 * Math.PI);

/** Net area of a set of lobes in leads I and aVF, the way the frontal axis is measured. */
function limbAxis(lobes: Lobe[]): number {
  let area: Vec3 = [0, 0, 0];
  for (const l of lobes) area = add(area, l.v, ((l.sl + l.sr) / 2) * ROOT_2PI);
  const e = toEight(area);
  const I = e[0];
  const aVF = e[1] - e[0] / 2;
  return (Math.atan2(aVF, I) * 180) / Math.PI;
}
const wrap = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

/** How far to turn the QRS in the frontal plane so its measured axis lands on `target`. The leads are not exactly the
 * Frank axes, so a turn of d does not move the axis by exactly d: scan whole degrees, then refine by secant steps. */
function turnFor(lobes: Lobe[], turning: number, target: number): number {
  const err = (d: number) => wrap(limbAxis(lobes.map((l, i) => (i < turning ? { ...l, v: rotate(l.v, d) } : l))) - target);
  let best = 0, be = Infinity;
  for (let d = -180; d < 180; d += 2) { const e = Math.abs(err(d)); if (e < be) { be = e; best = d; } }
  let a = best - 1, b = best + 1, ea = err(a), eb = err(b);
  for (let i = 0; i < 8 && Math.abs(eb) > 1e-6 && eb !== ea; i++) {
    const c = b - (eb * (b - a)) / (eb - ea);
    a = b; ea = eb; b = c; eb = err(c);
  }
  return Math.abs(eb) <= be ? b : best;
}

/** The QRS lobes for a width and bundle, before turning them to the chosen axis. */
function qrsLobes(w: number, bundle: Bundle): { lobes: Lobe[]; block: number; t: Vec3; axisFrom: number } {
  const k = smooth((w - 100) / 30); // 0 up to 100 ms, 1 from 130 ms: how complete the block is
  const normal = (c: number, amp = 1, termAmp = 1): Lobe[] => [
    sym(0.18 * c, 0.085 * c, scale(SEPTAL, amp)),
    sym(0.47 * c, 0.13 * c, scale(MAIN, amp)),
    sym(0.78 * c, 0.085 * c, scale(TERMINAL, amp * termAmp)),
  ];
  if (bundle === "right" && w > 96) {
    const c = 96;
    const e = w - c;
    const s = 0.2 * e + 6;
    const a = (0.25 + 0.85 * k) * Math.min(1, e / 6);
    return {
      lobes: [...normal(c, 1, 1 - 0.7 * k), sym(w - 2.5 * s, s, scale(RV_LATE, a))],
      block: k,
      t: add(T_NORMAL, unit(RV_LATE), -0.3 * k),
      axisFrom: 3, // only these turn: the late right-ventricular bump keeps its anatomical direction
    };
  }
  if (bundle === "left" && w > 96) {
    const lb: Lobe[] = [
      sym(0.15 * w, 0.06 * w, scale(L_SEPTAL, k)),
      sym(0.38 * w, 0.12 * w, scale(L_MAIN1, k)),
      sym(0.72 * w, 0.11 * w, scale(L_MAIN2, k)),
    ];
    return {
      lobes: [...normal(w, 1 - k), ...lb],
      block: k,
      t: add(scale(T_NORMAL, 1 - k), unit(L_MAIN1), -0.45 * k),
      axisFrom: 6,
    };
  }
  return { lobes: normal(w), block: 0, t: T_NORMAL, axisFrom: 3 };
}

/** A normally conducted beat (kind "normal") or an early ventricular beat ("pvc"), ms from its QRS onset. */
export function beatShape(p: PlayParams, kind: "normal" | "pvc" = "normal", withP = p.rhythm !== "af"): BeatShape {
  if (kind === "pvc") {
    return { lobes: [...PVC, PVC_T], st: null, from: -60, to: 520, pOn: null, qrsOff: 150, tOff: PVC_T.t + 2.5 * PVC_T.sr };
  }
  const w = p.qrs;
  const q = qrsLobes(w, p.bundle);
  // turn the QRS so its measured frontal axis lands on the slider (a few fixed-point steps; the leads are not
  // exactly the Frank axes, so one rotation is not enough)
  const turn = turnFor(q.lobes, q.axisFrom, p.axis);
  // the late right-ventricular bump keeps its anatomical direction
  const lobes = q.lobes.map((l, i) => (i < q.axisFrom ? { ...l, v: rotate(l.v, turn) } : l));
  // the T wave: ends at QT, falls faster than it rises
  const qt = Math.max(p.qt, w + 60);
  const sr = Math.min(60, Math.max(28, 0.1 * qt));
  const tp = qt - 2.5 * sr;
  const sl = Math.max(20, Math.min(1.7 * sr, (tp - w) / 3)); // rises gently from the J point
  lobes.push({ t: tp, sl, sr, v: rotate(q.t, 0.6 * turn) });
  let pOn: number | null = null;
  if (withP) {
    pOn = -p.pr;
    lobes.push(sym(pOn + 44, 17, P1), sym(pOn + 60, 17, P2));
  }
  const st = p.st ? { on: w, peak: tp, off: tp + 1.5 * sr, v: scale(ST_DIR, p.st) } : null;
  return { lobes, st, from: (pOn ?? 0) - 60, to: qt + 120, pOn, qrsOff: w, tOff: qt };
}

/** The heart vector of one beat at time t (ms from QRS onset). */
export function vectorAt(b: BeatShape, t: number): Vec3 {
  let x = 0, y = 0, z = 0;
  for (const l of b.lobes) {
    const d = t - l.t;
    const s = d < 0 ? l.sl : l.sr;
    const r = d / s;
    if (r > 5 || r < -5) continue;
    const g = Math.exp(-0.5 * r * r);
    x += g * l.v[0]; y += g * l.v[1]; z += g * l.v[2];
  }
  if (b.st) {
    const { on, peak, off, v } = b.st;
    const g = smooth((t - on + 6) / 16) * (1 - smooth((t - peak) / (off - peak)));
    if (g) { x += g * v[0]; y += g * v[1]; z += g * v[2]; }
  }
  return [x, y, z];
}

// ------------------------------------------------------------------------------------------------ the rhythm

/** Seeded random numbers (mulberry32), so the same settings always draw the same trace. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BeatTime { /** QRS onset, s. */ at: number; kind: "normal" | "pvc" }

/** When each QRS starts, from a little before 0 to a little after the end. */
export function schedule(p: PlayParams, seconds: number, seed = 11): BeatTime[] {
  const rr = 60 / p.hr;
  const r = rng(seed);
  const out: BeatTime[] = [];
  let t = -1.5 + 0.37 * rr; // a fixed phase, so dragging a slider does not make the beats jump around
  let k = 0;
  while (t < seconds + 1) {
    if (p.rhythm === "early" && k % 4 === 3) {
      out.push({ at: t - 0.38 * rr, kind: "pvc" }); // early by 38% of a beat, and the next one comes on time:
      t += rr; //                                        a full pause after it
    } else {
      out.push({ at: t, kind: "normal" });
      t += p.rhythm === "af" ? Math.max(0.28, rr * (0.62 + 0.76 * r())) : rr * (1 + 0.025 * Math.sin(2 * Math.PI * 0.22 * t));
    }
    k++;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the record

export interface Generated {
  fs: number;
  n: number;
  leads: readonly Lead12[];
  /** One Float32Array per lead (LEADS_12 order), mV. */
  data: Float32Array[];
  beats: BeatTime[];
}

export interface GenerateOptions { fs?: number; seconds?: number; noise?: boolean; seed?: number }

/** A 12-lead record (default 10 s at 500 Hz) for the settings. Pure: the same input gives the same output. */
export function generate(params: PlayParams, o: GenerateOptions = {}): Generated {
  const p = clampParams(params);
  const fs = o.fs ?? 500;
  const seconds = o.seconds ?? 10;
  const n = Math.round(seconds * fs);
  const beats = schedule(p, seconds, o.seed ?? 11);
  const shapes = { normal: beatShape(p, "normal"), pvc: beatShape(p, "pvc") };
  const eight = Array.from({ length: 8 }, () => new Float64Array(n));
  const step = 1000 / fs;
  // each beat draws only inside its own window
  for (const b of beats) {
    const s = shapes[b.kind];
    const i0 = Math.max(0, Math.ceil((b.at * 1000 + s.from) / step));
    const i1 = Math.min(n - 1, Math.floor((b.at * 1000 + s.to) / step));
    for (let i = i0; i <= i1; i++) {
      const v = vectorAt(s, i * step - b.at * 1000);
      if (!v[0] && !v[1] && !v[2]) continue;
      const e = toEight(v);
      for (let k = 0; k < 8; k++) eight[k][i] += e[k];
    }
  }
  if (p.rhythm === "af") {
    // fibrillatory waves: small, fast, irregular atrial activity, strongest in V1
    const r = rng((o.seed ?? 11) + 1);
    const f = [5.3 + r(), 6.6 + r(), 8.1 + r()];
    const ph = [r() * 6.28, r() * 6.28, r() * 6.28];
    const dir: Vec3 = [-0.012, 0.018, -0.04];
    for (let i = 0; i < n; i++) {
      const t = i / fs;
      const a = Math.sin(2 * Math.PI * f[0] * t + ph[0]) + 0.6 * Math.sin(2 * Math.PI * f[1] * t + ph[1]) + 0.35 * Math.sin(2 * Math.PI * f[2] * t + ph[2]);
      const e = toEight(scale(dir, a));
      for (let k = 0; k < 8; k++) eight[k][i] += e[k];
    }
  }
  if (o.noise !== false) {
    const r = rng((o.seed ?? 11) + 2);
    const gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
    for (let k = 0; k < 8; k++) {
      const wf = 0.15 + 0.2 * r();
      const wp = r() * 6.28;
      const mp = r() * 6.28;
      const col = eight[k];
      for (let i = 0; i < n; i++) {
        const t = i / fs;
        col[i] += 0.006 * gauss() + 0.03 * Math.sin(2 * Math.PI * wf * t + wp) + (fs >= 200 ? 0.004 * Math.sin(2 * Math.PI * 50 * t + mp) : 0);
      }
    }
  }
  const data = Array.from({ length: 12 }, () => new Float32Array(n));
  const row = new Float64Array(8);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 8; k++) row[k] = eight[k][i];
    const l = twelveFromEight(row);
    for (let j = 0; j < 12; j++) data[j][i] = l[j];
  }
  return { fs, n, leads: LEADS_12, data, beats };
}

/** The record as the viewer and the API take it: one row per sample, one value per lead. */
export function toRows(g: Generated): number[][] {
  const rows: number[][] = new Array(g.n);
  for (let i = 0; i < g.n; i++) {
    const r = new Array(12);
    for (let j = 0; j < 12; j++) r[j] = g.data[j][i];
    rows[i] = r;
  }
  return rows;
}

/** CSV with a header of lead names (what POST /v1/ecg/analyze takes, with fs given separately). Every value is
 * written so it parses back to exactly the same float32. */
export function toCsv(g: Generated, n = g.n): string {
  const lines = [g.leads.join(",")];
  for (let i = 0; i < n; i++) lines.push(g.data.map((c) => String(c[i])).join(","));
  return lines.join("\n") + "\n";
}

// ------------------------------------------------------------------------------------------------ the loop

export interface BeatVcg {
  fs: number;
  /** ms before and after QRS onset covered. */
  fromMs: number;
  toMs: number;
  x: Float64Array;
  y: Float64Array;
  z: Float64Array;
  /** The 12 leads of the same beat (noise-free), LEADS_12 order. */
  leads: Float64Array[];
  shape: BeatShape;
}

/** One noise-free normal beat, as a 3D loop and as 12 leads, for the loop and the heart. */
export function beatVcg(params: PlayParams, fs = 250): BeatVcg {
  const p = clampParams(params);
  const shape = beatShape(p, "normal");
  const fromMs = Math.min(-60, shape.from);
  const toMs = shape.to;
  const len = Math.round(((toMs - fromMs) / 1000) * fs) + 1;
  const x = new Float64Array(len), y = new Float64Array(len), z = new Float64Array(len);
  const leads = Array.from({ length: 12 }, () => new Float64Array(len));
  for (let i = 0; i < len; i++) {
    const v = vectorAt(shape, fromMs + (i * 1000) / fs);
    x[i] = v[0]; y[i] = v[1]; z[i] = v[2];
    const l = twelveFromEight(toEight(v));
    for (let j = 0; j < 12; j++) leads[j][i] = l[j];
  }
  return { fs, fromMs, toMs, x, y, z, leads, shape };
}

/** The largest ST elevation and depression (mV) across the 12 leads of a beat, 10 ms after the J point (the end of
 * the QRS), where the ST shift is fully on and the T wave has barely started. 12SL's ST amplitude, which PTB-XL+
 * reports and the familiarity rule compares with, is measured at the J point. */
export function stExtremes(params: PlayParams): { up: number; down: number } {
  const p = clampParams(params);
  const s = beatShape(p, "normal", false);
  const at = s.qrsOff + 10;
  const l = twelveFromEight(toEight(vectorAt(s, at)));
  return { up: Math.max(0, ...l), down: Math.min(0, ...l) };
}

export { LEADS_12, vectorFromEight };
