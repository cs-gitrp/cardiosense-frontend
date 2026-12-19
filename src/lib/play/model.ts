/**
 * The light model's reading path, ported from the backend so the browser reads exactly as the server does:
 *   preprocessing  cardiosense_ml/io/ecg.py model_window ("scratch" in serving.py): resample to 100 Hz with
 *                  scipy.signal.resample_poly (Kaiser-windowed FIR, beta 5), keep the first 10 s, never pad, float32
 *   calibration    sigmoid(logit / T) with the member's per-statement temperature (diagnose.py probabilities)
 *   calls          cardiosense_ml/conformal.py predict: class-conditional split conformal, empty sets filled by the
 *                  label missed by less, ties left as "can't tell"
 * Every step is checked against the Python code's own outputs (fixtures/python-reference.json, model.test.ts).
 */

export interface LightBundle {
  name: string;
  version: string;
  input: { leads: string[]; units: string; min_seconds: number; max_seconds: number; fs: number };
  model: { file: string; sha256: string; bytes: number; prep: string; output: string; temperatures: number[] };
  test: { dataset: string; macro_auc: number; macro_auc_ci95: [number, number] };
  threshold_rule: string;
  statements: { code: string; name: string; threshold: number | null; test_auc: number | null }[];
  conformal: { alpha: string; promise: string; method: string; fit: ConformalFit };
  limitations: string[];
  intended_use: string;
}

export interface ConformalFit {
  q_pos: (number | null)[];
  q_neg: (number | null)[];
  alpha?: number[];
  alpha_neg?: number[];
  n_pos?: number[];
  n_neg?: number[];
}

// ------------------------------------------------------------------------------------------------ resampling

/** Modified Bessel function of the first kind, order 0 (power series; converges fast for the Kaiser beta used). */
export function besselI0(x: number): number {
  let sum = 1, term = 1;
  const q = (x * x) / 4;
  for (let k = 1; k < 500; k++) {
    term *= q / (k * k);
    sum += term;
    if (term < sum * 1e-17) break;
  }
  return sum;
}

/** scipy.signal.firwin(numtaps, cutoff, window=("kaiser", beta)): low-pass, cutoff relative to Nyquist, scaled to
 * unit gain at 0 Hz. */
export function firwinKaiser(numtaps: number, cutoff: number, beta: number): Float64Array {
  const alpha = 0.5 * (numtaps - 1);
  const h = new Float64Array(numtaps);
  const i0b = besselI0(beta);
  const sinc = (x: number) => (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x));
  let s = 0;
  for (let i = 0; i < numtaps; i++) {
    const m = i - alpha;
    const r = (2 * i) / (numtaps - 1) - 1;
    const w = besselI0(beta * Math.sqrt(Math.max(0, 1 - r * r))) / i0b;
    h[i] = cutoff * sinc(cutoff * m) * w;
    s += h[i];
  }
  for (let i = 0; i < numtaps; i++) h[i] /= s;
  return h;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** Rational approximation p/q of x with q <= maxDen: Python's Fraction(x).limit_denominator(maxDen), on the exact
 * binary value of x (BigInt, so nothing rounds). */
export function limitDenominator(x: number, maxDen = 1000): [number, number] {
  if (!(x > 0) || !Number.isFinite(x)) throw new Error("limitDenominator needs a positive finite number");
  const B0 = BigInt(0), B1 = BigInt(1), B2 = BigInt(2);
  let v = x, den = B1;
  while (!Number.isInteger(v)) { v *= 2; den *= B2; } // doubling is exact in floating point
  const num0 = BigInt(v);
  const g = (a: bigint, b: bigint): bigint => (b ? g(b, a % b) : a);
  const gg = g(num0, den);
  const N = num0 / gg, D = den / gg;
  const max = BigInt(maxDen);
  if (D <= max) return [Number(N), Number(D)];
  let p0 = B0, q0 = B1, p1 = B1, q1 = B0, n = N, d = D;
  for (;;) {
    const a = n / d;
    const q2 = q0 + a * q1;
    if (q2 > max) break;
    [p0, q0, p1, q1] = [p1, q1, p0 + a * p1, q2];
    [n, d] = [d, n - a * d];
  }
  const k = (max - q0) / q1;
  const b1n = p0 + k * p1, b1d = q0 + k * q1;
  const abs = (z: bigint) => (z < B0 ? -z : z);
  // |p1/q1 - N/D| <= |b1n/b1d - N/D|, cross-multiplied (Python keeps bound2 on a tie)
  if (abs(p1 * D - N * q1) * b1d <= abs(b1n * D - N * b1d) * q1) return [Number(p1), Number(q1)];
  return [Number(b1n), Number(b1d)];
}

const filters = new Map<string, Float64Array>();

/** scipy.signal.resample_poly(x, up, down) with its defaults (window ("kaiser", 5.0), zero padding), in float64. */
export function resamplePoly(x: ArrayLike<number>, upIn: number, downIn: number): Float64Array {
  const g = gcd(upIn, downIn);
  const up = upIn / g, down = downIn / g;
  const nIn = x.length;
  if (up === 1 && down === 1) return Float64Array.from(x);
  const nOut = Math.ceil((nIn * up) / down);
  const maxRate = Math.max(up, down);
  const halfLen = 10 * maxRate;
  const key = `${up}/${down}`;
  let h = filters.get(key);
  if (!h) {
    const base = firwinKaiser(2 * halfLen + 1, 1 / maxRate, 5.0);
    // h *= up, then zero-padded in front so the output lines up (scipy's n_pre_pad)
    const nPre = down - (halfLen % down);
    h = new Float64Array(nPre + base.length);
    for (let i = 0; i < base.length; i++) h[nPre + i] = base[i] * up;
    filters.set(key, h);
  }
  const nPre = down - (halfLen % down);
  const nPreRemove = Math.floor((halfLen + nPre) / down);
  // upfirdn: y[k] = sum_j h[j] * xu[k*down - j], xu = x upsampled by up (zeros between samples)
  const y = new Float64Array(nOut);
  const hl = h.length;
  for (let o = 0; o < nOut; o++) {
    const k = o + nPreRemove;
    const pos = k * down; // index into the upsampled signal
    // j such that (pos - j) is a multiple of up and 0 <= (pos - j) / up < nIn
    let acc = 0;
    let j = pos % up;
    let xi = (pos - j) / up;
    if (xi >= nIn) { const skip = xi - (nIn - 1); j += skip * up; xi -= skip; }
    for (; j < hl && xi >= 0; j += up, xi--) acc += h[j] * x[xi];
    y[o] = acc;
  }
  return y;
}

// ------------------------------------------------------------------------------------------------ the window

export interface ModelInput {
  /** [12, n] row-major (lead after lead), float32: the tensor ecg_mv_100hz [1, 12, n]. */
  data: Float32Array;
  n: number;
  notes: string[];
}

/** model_window: the signal at 100 Hz, at most 10 s, never padded, float32. `leads` are float32 columns (an ECG's
 * signal is float32 on the server too). */
export function modelWindow(leads: ArrayLike<number>[], fs: number, fsOut = 100, maxSeconds = 10): ModelInput {
  if (leads.length !== 12) throw new Error("The model needs all 12 leads.");
  let cols: ArrayLike<number>[];
  if (Math.abs(fs - fsOut) < 1e-6) cols = leads;
  else {
    const [up, down] = limitDenominator(fsOut / fs, 1000);
    const ratio = up / down;
    const nOut = Math.round(leads[0].length * ratio);
    cols = leads.map((c) => {
      const r = resamplePoly(c, up, down);
      return r.length === nOut ? r : r.subarray(0, nOut);
    });
  }
  const notes: string[] = [];
  let n = cols[0].length;
  const keep = Math.round(maxSeconds * fsOut);
  if (n > keep) {
    notes.push(`The first ${maxSeconds} s of ${Math.round(leads[0].length / fs)} s were analysed.`);
    n = keep;
  }
  const data = new Float32Array(12 * n);
  for (let j = 0; j < 12; j++) {
    const c = cols[j];
    for (let i = 0; i < n; i++) data[j * n + i] = c[i];
  }
  return { data, n, notes };
}

// ------------------------------------------------------------------------------------------------ calibration

export function calibrate(logits: ArrayLike<number>, temperatures: ArrayLike<number>): number[] {
  const out = new Array(logits.length);
  for (let i = 0; i < logits.length; i++) out[i] = 1 / (1 + Math.exp(-(logits[i] / temperatures[i])));
  return out;
}

// ------------------------------------------------------------------------------------------------ conformal calls

export const PRESENT = 1, ABSENT = 0, UNSURE = -1;
export type Call = typeof PRESENT | typeof ABSENT | typeof UNSURE;
export const CALL_NAMES: Record<Call, "likely" | "unlikely" | "can't tell"> = { 1: "likely", 0: "unlikely", [-1]: "can't tell" } as never;

const qv = (v: number | null | undefined) => (v == null ? Infinity : v);

/** conformal.predict for one record: calibrated probabilities to calls. */
export function conformalCalls(p: ArrayLike<number>, fit: ConformalFit): Call[] {
  const out: Call[] = new Array(p.length);
  for (let j = 0; j < p.length; j++) {
    const qp = qv(fit.q_pos[j]);
    const qn = qv(fit.q_neg[j]);
    const keepPos = 1 - p[j] <= qp;
    const keepNeg = p[j] <= qn;
    if (keepPos && !keepNeg) out[j] = PRESENT;
    else if (keepNeg && !keepPos) out[j] = ABSENT;
    else if (keepPos && keepNeg) out[j] = UNSURE;
    else {
      // empty set (both q finite here): the label it misses by less
      const missPos = 1 - p[j] - qp;
      const missNeg = p[j] - qn;
      out[j] = missPos < missNeg ? PRESENT : missNeg < missPos ? ABSENT : UNSURE;
    }
    // never "unlikely" above one half, whatever the fit allows (the backend's conformal.spoken, 19 Dec 2026)
    if (out[j] === ABSENT && p[j] > 0.5) out[j] = UNSURE;
  }
  return out;
}

export interface StatementReading {
  code: string;
  name: string;
  p: number;
  call: "likely" | "unlikely" | "can't tell";
  threshold: number | null;
  testAuc: number | null;
}

/** The whole reading from raw logits: calibrated probability, call and cut-off per statement, in bundle order. */
export function readLogits(logits: ArrayLike<number>, b: LightBundle): StatementReading[] {
  const p = calibrate(logits, b.model.temperatures);
  const calls = conformalCalls(p, b.conformal.fit);
  return b.statements.map((s, j) => ({
    code: s.code, name: s.name, p: p[j], call: CALL_NAMES[calls[j]], threshold: s.threshold, testAuc: s.test_auc,
  }));
}

/**
 * Where one statement's calls change, as probabilities: unlikely below `lo`, likely above `hi`, can't tell between.
 * Read off the conformal fit: "present" stays in the set while p >= 1 - q_pos, "absent" while p <= q_neg. An
 * infinite q means that label is never ruled out (lo = 0: never unlikely; hi = 1: never likely). When the two
 * classes separate (1 - q_pos > q_neg) the sets are empty between them and the call goes to the nearer label, so the
 * boundary is the midpoint and there is no can't-tell band. "Unlikely" is never said above one half, so `lo` stops
 * there: a common finding like sinus rhythm then has a can't-tell band from one half up.
 */
export function callZones(fit: ConformalFit, j: number): { lo: number; hi: number } {
  const a = Math.max(0, 1 - qv(fit.q_pos[j]));
  const b = Math.min(1, qv(fit.q_neg[j]));
  const zones = a <= b ? { lo: a, hi: b } : { lo: (a + b) / 2, hi: (a + b) / 2 };
  return { ...zones, lo: Math.min(zones.lo, 0.5) };
}

/** The call a probability would get, from the zones (matches conformalCalls up to ties at the edges). */
export function callFromZones(p: number, z: { lo: number; hi: number }): "likely" | "unlikely" | "can't tell" {
  return p > z.hi ? "likely" : p < z.lo ? "unlikely" : "can't tell";
}
