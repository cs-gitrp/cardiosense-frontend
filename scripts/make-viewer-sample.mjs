#!/usr/bin/env node
/**
 * Generates public/samples/viewer-demo.json: a SYNTHETIC 12-lead ECG for the
 * viewer demo. It is not a recording of any person.
 *
 * - 500 Hz, 10 s, millivolts, sinus rhythm around 72 bpm with a little
 *   breathing-related variation, small baseline wander and noise.
 * - Each beat is a sum of Gaussian P, Q, R, S and (skewed) T waves.
 * - Only leads I and II (and V1-V6) are synthesised; the other limb leads are
 *   derived exactly from them, as Einthoven's and Goldberger's laws require:
 *     III = II - I, aVR = -(I + II) / 2, aVL = I - II / 2, aVF = II - I / 2
 * - A made-up "attribution" (highlight) is included to demonstrate the
 *   overlay. It is illustrative only, not the output of any model.
 *
 * Deterministic: a fixed seed gives the same file every time.
 * Usage: node scripts/make-viewer-sample.mjs [outFile]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(process.argv[2] ?? resolve(ROOT, "public/samples/viewer-demo.json"));

const FS = 500;
const SECONDS = 10;
const N = FS * SECONDS;
const SEED = 20261212;

// ── Seeded random numbers ──────────────────────────────────────────────────
function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(SEED);
function gauss() {
  let u = 0;
  while (u === 0) u = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

// ── Beat timing ────────────────────────────────────────────────────────────
const beats = [];
{
  let t = 0.42;
  while (t < SECONDS + 1) {
    beats.push(t);
    const rr = 0.835 + 0.035 * Math.sin((2 * Math.PI * t) / 4.2) + 0.008 * gauss();
    t += rr;
  }
}
const rrAt = (k) => (k + 1 < beats.length ? beats[k + 1] - beats[k] : beats[k] - beats[k - 1]);

// ── Wave shapes ────────────────────────────────────────────────────────────
const g = (x, mu, sigma) => Math.exp(-0.5 * ((x - mu) / sigma) ** 2);
/** Skewed bump: wider on the left (slow rise), narrower on the right. */
const skew = (x, mu, left, right) => g(x, mu, x < mu ? left : right);

/**
 * Per-lead amplitudes in mV. p2 = second (negative) half of a biphasic P (V1).
 * dt = small activation delay of the QRS in that lead (s).
 */
const LEADS = {
  I: { p: 0.08, q: -0.04, r: 0.65, s: -0.08, t: 0.22 },
  II: { p: 0.14, q: -0.07, r: 1.05, s: -0.14, t: 0.3 },
  V1: { p: 0.06, p2: -0.05, q: 0, r: 0.18, s: -0.85, t: 0.08, dt: -0.004 },
  V2: { p: 0.07, q: 0, r: 0.36, s: -1.25, t: 0.45, dt: -0.002 },
  V3: { p: 0.07, q: 0, r: 0.75, s: -0.85, t: 0.48 },
  V4: { p: 0.08, q: 0, r: 1.35, s: -0.45, t: 0.42, dt: 0.002 },
  V5: { p: 0.08, q: -0.08, r: 1.25, s: -0.2, t: 0.34, dt: 0.004 },
  V6: { p: 0.07, q: -0.07, r: 0.95, s: -0.1, t: 0.26, dt: 0.005 },
};

function beatValue(a, x, rr) {
  // x = seconds from this beat's R peak
  const dt = a.dt ?? 0;
  const qt = 0.3 * Math.sqrt(rr / 0.835);
  let v = 0;
  v += a.p * g(x, -0.165, 0.022);
  if (a.p2) v += a.p2 * g(x, -0.135, 0.018);
  v += a.q * g(x, -0.028 + dt, 0.0075);
  v += a.r * g(x, 0 + dt, 0.0105);
  v += a.s * g(x, 0.03 + dt, 0.011);
  v += a.t * skew(x, qt, 0.06, 0.038);
  return v;
}

function synthLead(a, phase) {
  const out = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const t = i / FS;
    let v = 0;
    for (let k = 0; k < beats.length; k++) {
      const x = t - beats[k];
      if (x < -0.35 || x > 0.65) continue;
      v += beatValue(a, x, rrAt(k));
    }
    v += 0.035 * Math.sin(2 * Math.PI * 0.23 * t + phase); // breathing baseline wander
    v += 0.007 * gauss(); // noise
    out[i] = v;
  }
  return out;
}

const r3 = (v) => Math.round(v * 1000) / 1000;
const r4 = (v) => Math.round(v * 10000) / 10000;

const I = synthLead(LEADS.I, 0.3).map(r3);
const II = synthLead(LEADS.II, 1.1).map(r3);
const V = ["V1", "V2", "V3", "V4", "V5", "V6"].map((name, k) => synthLead(LEADS[name], 2 + k * 0.7).map(r3));

const NAMES = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];
const signal = new Array(N);
let worst = 0;
for (let i = 0; i < N; i++) {
  const a = I[i];
  const b = II[i];
  const III = r3(b - a);
  const aVR = r4(-(a + b) / 2);
  const aVL = r4(a - b / 2);
  const aVF = r4(b - a / 2);
  worst = Math.max(
    worst,
    Math.abs(III - (b - a)),
    Math.abs(aVR + (a + b) / 2),
    Math.abs(aVL - (a - b / 2)),
    Math.abs(aVF - (b - a / 2)),
  );
  signal[i] = [a, b, III, aVR, aVL, aVF, ...V.map((lead) => lead[i])];
}
if (worst > 1e-9) throw new Error(`Limb-lead identities broken by ${worst}`);

// ── Illustrative highlight (not a model output) ────────────────────────────
function bumps(centres, amp, sigma) {
  const out = new Array(N);
  for (let i = 0; i < N; i++) {
    const t = i / FS;
    let v = 0;
    for (const c of centres) if (Math.abs(t - c) < 5 * sigma) v += amp * g(t, c, sigma);
    out[i] = Math.round(v * 1000) / 1000;
  }
  return out;
}
const qrs = beats.filter((b) => b < SECONDS);
const tw = beats.map((b, k) => b + 0.3 * Math.sqrt(rrAt(k) / 0.835)).filter((b) => b < SECONDS);
const add = (x, y) => x.map((v, i) => Math.round((v + y[i]) * 1000) / 1000);
const attributions = [
  { lead: "V1", values: bumps(qrs, 2.1, 0.028) },
  { lead: "V2", values: add(bumps(qrs, 3.2, 0.03), bumps(tw, 1.1, 0.05)) },
  { lead: "V3", values: add(bumps(qrs, 2.4, 0.03), bumps(tw, 0.9, 0.05)) },
  { lead: "II", values: bumps(qrs, 0.9, 0.025) },
];

const doc = {
  meta: {
    synthetic: true,
    description:
      "Synthetic 12-lead ECG made by scripts/make-viewer-sample.mjs (sum-of-Gaussians beats). Not a recording of any person. The attributions are illustrative and do not come from any model.",
    seed: SEED,
    heartRateBpm: Math.round(60 / ((beats[beats.length - 1] - beats[0]) / (beats.length - 1))),
  },
  ecg: { fs: FS, leads: NAMES, signal },
  attributions,
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(doc));
console.log(`Wrote ${OUT}: ${N} samples x ${NAMES.length} leads, ${qrs.length} beats, ~${doc.meta.heartRateBpm} bpm.`);
