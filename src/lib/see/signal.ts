/**
 * From the API's display signal to beats: lead extraction, R-peak detection, a beat-by-beat rhythm summary,
 * a median beat per lead, and the P/QRS/T timings that drive the See tools.
 *
 * Pure functions, no DOM. Times inside a beat are in milliseconds from the beat's fiducial point (the peak of the
 * QRS's spatial velocity, called "R" here), so the median beat, the 3D loop and the living heart share one clock.
 */
import { canonicalLeadName, STANDARD_LEADS, type StandardLead } from "@/components/ecg/leads";
import type { Display, Measurements } from "@/lib/cardiosense/types";

export type Lead = StandardLead;
export type LeadMap = Partial<Record<Lead, Float64Array>>;

export interface LeadSet {
  fs: number;
  /** Samples per lead. */
  n: number;
  seconds: number;
  /** Usable leads only (present for at least 90% of the time and not flat). NaN marks a missing sample. */
  leads: LeadMap;
  /** Limb leads rebuilt from the other two (Einthoven: II = I + III). */
  derived: Lead[];
  /** Standard leads that are absent, mostly missing or flat. */
  unusable: Lead[];
}

export type SignalProblem = "no-signal" | "too-short" | "flat" | "no-beats";

export type LeadsResult = { ok: true; set: LeadSet } | { ok: false; problem: SignalProblem };

/** Shortest recording the See tools work on: enough for a few beats to make a median. */
export const MIN_SECONDS = 2.5;
const MIN_PRESENT = 0.9;
/** mV: a lead whose spread is below this carries no ECG. */
const FLAT_MV = 0.01;

function spread(x: Float64Array): number {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < x.length; i++) {
    const v = x[i];
    if (Number.isNaN(v)) continue;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  return hi > lo ? hi - lo : 0;
}

/** Pull the standard leads out of the display signal ([sample][lead], nulls for missing samples). */
export function leadsFromDisplay(d: Display | null | undefined): LeadsResult {
  if (!d || !Array.isArray(d.signal) || !Array.isArray(d.leads) || !(d.fs > 0)) return { ok: false, problem: "no-signal" };
  const n = d.signal.length;
  if (n === 0) return { ok: false, problem: "no-signal" };
  const fs = d.fs;
  if (n / fs < MIN_SECONDS) return { ok: false, problem: "too-short" };
  // volts would look flat in mV terms; the API sends mV, but be safe
  const scale = /^(v|volt)/i.test(d.units ?? "") ? 1000 : /^(uv|µv|microv)/i.test(d.units ?? "") ? 0.001 : 1;

  const leads: LeadMap = {};
  const unusable: Lead[] = [];
  const cols = new Map<Lead, number>();
  d.leads.forEach((name, i) => {
    const c = canonicalLeadName(name);
    if (c && !cols.has(c)) cols.set(c, i);
  });
  for (const lead of STANDARD_LEADS) {
    const col = cols.get(lead);
    if (col === undefined) { unusable.push(lead); continue; }
    const x = new Float64Array(n);
    let present = 0;
    for (let i = 0; i < n; i++) {
      const v = d.signal[i]?.[col];
      if (typeof v === "number" && Number.isFinite(v)) { x[i] = v * scale; present++; } else x[i] = NaN;
    }
    if (present / n < MIN_PRESENT || spread(x) < FLAT_MV) { unusable.push(lead); continue; }
    fillGaps(x);
    leads[lead] = x;
  }

  const derived: Lead[] = [];
  const { I, II, III } = leads;
  const sub = (a: Float64Array, b: Float64Array, sign: 1 | -1) => a.map((v, i) => v + sign * b[i]);
  if (!I && II && III) { leads.I = sub(II, III, -1); derived.push("I"); }
  else if (!II && I && III) { leads.II = sub(I, III, 1); derived.push("II"); }
  else if (!III && I && II) { leads.III = sub(II, I, -1); derived.push("III"); }
  const stillUnusable = unusable.filter((l) => !derived.includes(l));

  if (Object.keys(leads).length === 0) return { ok: false, problem: "flat" };
  return { ok: true, set: { fs, n, seconds: n / fs, leads, derived, unusable: stillUnusable } };
}

/** Short gaps (under 10% of the record) are bridged linearly so filters and medians see a continuous trace. */
function fillGaps(x: Float64Array) {
  let last = -1;
  for (let i = 0; i < x.length; i++) {
    if (Number.isNaN(x[i])) continue;
    if (last === -1 && i > 0) x.fill(x[i], 0, i);
    else if (i - last > 1) for (let k = last + 1; k < i; k++) x[k] = x[last] + ((x[i] - x[last]) * (k - last)) / (i - last);
    last = i;
  }
  if (last >= 0 && last < x.length - 1) x.fill(x[last], last + 1);
}

// ---------------------------------------------------------------------------------------------- small helpers

export function median(values: ArrayLike<number>): number {
  const a = Array.from(values).filter((v) => !Number.isNaN(v)).sort((p, q) => p - q);
  if (!a.length) return NaN;
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

function percentile(values: Float64Array, p: number): number {
  const a = Float64Array.from(values).sort();
  return a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))];
}

function movingMean(x: Float64Array, w: number): Float64Array {
  const out = new Float64Array(x.length);
  const h = Math.max(0, Math.floor(w / 2));
  let s = 0;
  let lo = 0;
  let hi = -1;
  for (let i = 0; i < x.length; i++) {
    const a = Math.max(0, i - h);
    const b = Math.min(x.length - 1, i + h);
    while (hi < b) s += x[++hi];
    while (lo < a) s -= x[lo++];
    out[i] = s / (hi - lo + 1);
  }
  return out;
}

/** Spatial velocity: the root of summed squared slopes over all usable leads (high where the QRS is). */
export function spatialVelocity(leads: LeadMap, n: number, fs: number): Float64Array {
  const k = Math.max(1, Math.round(0.004 * fs));
  const sv = new Float64Array(n);
  for (const x of Object.values(leads)) {
    if (!x) continue;
    for (let i = k; i < n - k; i++) {
      const d = x[i + k] - x[i - k];
      sv[i] += d * d;
    }
  }
  for (let i = 0; i < n; i++) sv[i] = Math.sqrt(sv[i]);
  return sv;
}

// ---------------------------------------------------------------------------------------------- R peaks

/**
 * QRS detection in the spirit of Pan and Tompkins (1985), on the spatial velocity of all leads: smooth over 40 ms,
 * keep peaks above 30% of the 98th percentile with a 250 ms refractory period, drop T waves (under 440 ms after a
 * beat with less than half its slope; they look within 360, but a paced or long QT beat ends later), then search back with half the threshold in any gap longer than 1.66 times
 * the median RR. What the search back finds must also be the size of a beat: a spike of muscle noise is as steep as
 * one but a fraction of its height, and counting it would hide the very pause it stands in.
 */
/** A beat found by searching back is at least this much of the usual beat's height. In 530 PTB-XL recordings the noise
 *  it stopped on stood at 0.11 to 0.20 of a beat, and the true beats at 0.61 and more. */
const SEARCH_BACK_SIZE = 0.3;
const T_WINDOW = 0.44;

// ---------------------------------------------------------------------------------------------- mains hum and pacing spikes

/** The mean over one cycle of the mains: hum of that frequency adds up to nothing. */
function overOneCycle(x: Float64Array, w: number): Float64Array {
  const n = x.length, h = Math.floor(w / 2), end = (w - (2 * h - 1)) / 2, out = new Float64Array(n), at = (i: number) => x[Math.max(0, Math.min(n - 1, i))];
  let s = 0;
  for (let k = -h + 1; k < h; k++) s += at(k);
  for (let i = 0; i < n; i++) {
    out[i] = (s + end * (at(i - h) + at(i + h))) / w;
    s += at(i + h) - at(i - h + 1);
  }
  return out;
}
/** Hum repeats itself exactly, cycle after cycle; a heartbeat and a muscle don't. So what is left of a lead after one
 *  cycle's mean is asked whether it looks the same some cycles on (a time at which 50 Hz and 60 Hz point opposite ways),
 *  and only if it does is the hum (the middle of fifteen cycles, which no single beat can sway) taken away. */
function withoutHum(x: Float64Array, fs: number, mains: 50 | 60): Float64Array {
  const cycle = fs / mains, n = x.length;
  if (cycle < 4 || n < fs) return x;
  const smooth = overOneCycle(x, cycle), rest = x.map((v, i) => v - smooth[i]), some: number[] = [], one = Math.round(cycle);
  for (let i = one - 1; i >= 0; i--) { rest[i] = rest[i + one]; rest[n - 1 - i] = rest[n - 1 - i - one]; }   // half a cycle is missing at each end
  for (let i = 0; i < n; i += 7) some.push(Math.abs(rest[i]));
  const cap = 3 * median(some), clip = (v: number) => Math.max(-cap, Math.min(cap, v)), far = Math.round((mains === 50 ? 8 : 9) * cycle);
  let same = 0, all = 0;
  for (let i = 0; i + far < n; i++) { const a = clip(rest[i]); same += a * clip(rest[i + far]); all += a * a; }
  if (!(all > 0) || same / all < 0.5) return x;
  const lags = Array.from({ length: 15 }, (_, m) => Math.round((m - 7) * cycle)), near = new Array<number>(15), out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let k = 0;
    for (const l of lags) if (i + l >= 0 && i + l < n) near[k++] = rest[i + l];
    out[i] = x[i] - median(near.slice(0, k));
  }
  return out;
}
/** A pacemaker's spike lasts a few milliseconds: far off the middle of the 12 ms around it. The top of a beat is not. */
function withoutSpikes(x: Float64Array, fs: number): Float64Array {
  const h = Math.max(1, Math.round(0.006 * fs)), out = Float64Array.from(x);
  for (let i = h; i < x.length - h; i++) {
    if (Math.abs(x[i] - (x[i - h] + x[i + h]) / 2) < SPIKE_MV) continue;
    const m = median(Array.from(x.slice(i - h, i + h + 1)));
    if (Math.abs(x[i] - m) >= SPIKE_MV) out[i] = m;
  }
  return out;
}
const SPIKE_MV = 0.25;
const steadied = new WeakMap<LeadSet, LeadMap>();
/** The leads without mains hum and pacing spikes: for finding things in, never for drawing or measuring height. */
export function steady(set: LeadSet): LeadMap {
  let got = steadied.get(set);
  if (!got) steadied.set(set, got = Object.fromEntries(Object.entries(set.leads).map(([l, x]) => [l, withoutSpikes(withoutHum(withoutHum(x as Float64Array, set.fs, 50), set.fs, 60), set.fs)])) as LeadMap);
  return got;
}

export function detectBeats(set: LeadSet): number[] {
  const { fs, n } = set, leads = steady(set);
  const e = movingMean(spatialVelocity(leads, n, fs), Math.round(0.04 * fs));
  const p98 = percentile(e, 0.98);
  if (!(p98 > 0)) return [];
  const thr = 0.3 * p98;
  const refractory = Math.round(0.25 * fs);

  const localMax = (from: number, to: number, t: number) => {
    const out: number[] = [];
    for (let i = Math.max(1, from); i < Math.min(n - 1, to); i++) {
      if (e[i] >= t && e[i] >= e[i - 1] && e[i] > e[i + 1]) out.push(i);
    }
    return out;
  };
  const tWindow = Math.round(T_WINDOW * fs);
  const keep = (cands: number[], accepted: number[]) => {
    const sorted = [...cands].sort((a, b) => e[b] - e[a]);
    for (const c of sorted) if (accepted.every((a) => Math.abs(a - c) >= refractory)) accepted.push(c);
    accepted.sort((a, b) => a - b);
    // a T wave: soon after a beat and less than half its slope (the Pan-Tompkins rule)
    return accepted.filter((c, i) => !(i > 0 && c - accepted[i - 1] < tWindow && e[c] < 0.5 * e[accepted[i - 1]]));
  };

  let peaks = keep(localMax(0, n, thr), []);
  if (peaks.length >= 3) {
    const rr = median(peaks.slice(1).map((p, i) => p - peaks[i]));
    const extra: number[] = [];
    for (let i = 1; i < peaks.length; i++) {
      if (peaks[i] - peaks[i - 1] > 1.66 * rr) extra.push(...localMax(peaks[i - 1] + refractory, peaks[i] - refractory, thr / 2));
    }
    const h = Math.round(0.05 * fs), all = Object.values(leads) as Float64Array[];
    const size = (p: number) => Math.hypot(...all.map((x) => spread(x.slice(Math.max(0, p - h), Math.min(n, p + h + 1)))));
    const usual = extra.length ? median(peaks.map(size)) : 0, real = extra.filter((p) => size(p) >= SEARCH_BACK_SIZE * usual);
    if (real.length) peaks = keep(real, peaks);
  }
  return peaks;
}

// ---------------------------------------------------------------------------------------------- rhythm

export type BeatShape = "same" | "different";

export interface Beat {
  /** Seconds from the start of the recording. */
  t: number;
  sample: number;
  /** Seconds since the previous beat; null for the first. */
  rrBefore: number | null;
  /** Came before 85% of the usual gap, in an otherwise regular rhythm. */
  early: boolean;
  /** Its QRS shape differs from the usual beat (correlation under 0.8). */
  shape: BeatShape;
}

export type Regularity = "regular" | "early-beats" | "irregular" | "too-few";

export interface Rhythm {
  beats: Beat[];
  seconds: number;
  /** Median RR in seconds; null with fewer than two beats. */
  rrMedian: number | null;
  rrMin: number | null;
  rrMax: number | null;
  /** Coefficient of variation of RR (SD / mean). */
  cv: number | null;
  /** Beats per minute from the median RR. */
  rateBpm: number | null;
  regularity: Regularity;
  earlyCount: number;
  differentCount: number;
}

export const EARLY_FRACTION = 0.85;
export const IRREGULAR_CV = 0.1;

/** Correlation of each beat's QRS (±80 ms, all leads) with the median QRS. */
function shapeCorrelations(set: LeadSet, peaks: number[]): number[] {
  const h = Math.round(0.08 * set.fs);
  const leads = Object.values(set.leads).filter(Boolean) as Float64Array[];
  const usable = peaks.map((p) => p - h >= 0 && p + h < set.n);
  const seg = (p: number) => {
    const v: number[] = [];
    for (const x of leads) {
      let m = 0;
      for (let i = -h; i <= h; i++) m += x[p + i];
      m /= 2 * h + 1;
      for (let i = -h; i <= h; i++) v.push(x[p + i] - m);
    }
    return v;
  };
  const segs = peaks.map((p, i) => (usable[i] ? seg(p) : null));
  const full = segs.filter(Boolean) as number[][];
  if (!full.length) return peaks.map(() => 1);
  const tmpl = full[0].map((_, j) => median(full.map((s) => s[j])));
  const corr = (a: number[], b: number[]) => {
    let ab = 0, aa = 0, bb = 0;
    for (let j = 0; j < a.length; j++) { ab += a[j] * b[j]; aa += a[j] * a[j]; bb += b[j] * b[j]; }
    return aa > 0 && bb > 0 ? ab / Math.sqrt(aa * bb) : 1;
  };
  return segs.map((s) => (s ? corr(s, tmpl) : 1));
}

/** Classify RR intervals from beat sample indices. Exported for tests with hand-made beat times. */
export function classifyRhythm(peaks: number[], fs: number, seconds: number, shapes?: number[]): Rhythm {
  const beats: Beat[] = peaks.map((p, i) => ({
    t: p / fs,
    sample: p,
    rrBefore: i ? (p - peaks[i - 1]) / fs : null,
    early: false,
    shape: shapes && shapes[i] < 0.8 ? "different" : "same",
  }));
  const rr = beats.map((b) => b.rrBefore).filter((v): v is number => v !== null);
  const differentCount = beats.filter((b) => b.shape === "different").length;
  if (rr.length < 2) {
    return { beats, seconds, rrMedian: rr[0] ?? null, rrMin: rr[0] ?? null, rrMax: rr[0] ?? null, cv: null,
      rateBpm: rr[0] ? 60 / rr[0] : null, regularity: "too-few", earlyCount: 0, differentCount };
  }
  const rrMedian = median(rr);
  const mean = rr.reduce((s, v) => s + v, 0) / rr.length;
  const sd = Math.sqrt(rr.reduce((s, v) => s + (v - mean) ** 2, 0) / rr.length);
  const cv = sd / mean;
  // early beats: a short gap; in a regular rhythm it is usually followed by a longer (compensatory) one
  for (const b of beats) if (b.rrBefore !== null && b.rrBefore < EARLY_FRACTION * rrMedian) b.early = true;
  const earlyCount = beats.filter((b) => b.early).length;
  // the spacing without the gaps that touch an early beat: if that is still uneven, the rhythm is irregular
  const clean = beats
    .map((b, i) => (b.rrBefore !== null && !b.early && !beats[i - 1]?.early ? b.rrBefore : null))
    .filter((v): v is number => v !== null);
  const cleanMean = clean.length ? clean.reduce((s, v) => s + v, 0) / clean.length : mean;
  const cleanCv = clean.length >= 2 ? Math.sqrt(clean.reduce((s, v) => s + (v - cleanMean) ** 2, 0) / clean.length) / cleanMean : cv;
  const deviating = rr.filter((v) => Math.abs(v - rrMedian) > 0.15 * rrMedian).length / rr.length;
  const irregular = (cleanCv > IRREGULAR_CV && deviating > 0.25) || earlyCount > rr.length / 3;
  if (irregular) for (const b of beats) b.early = false;
  return {
    beats,
    seconds,
    rrMedian,
    rrMin: Math.min(...rr),
    rrMax: Math.max(...rr),
    cv,
    rateBpm: 60 / rrMedian,
    regularity: irregular ? "irregular" : earlyCount ? "early-beats" : "regular",
    earlyCount: irregular ? 0 : earlyCount,
    differentCount,
  };
}

export function rhythmOf(set: LeadSet, peaks: number[]): Rhythm {
  return classifyRhythm(peaks, set.fs, set.seconds, shapeCorrelations(set, peaks));
}

// ---------------------------------------------------------------------------------------------- median beat

export interface MedianBeat {
  fs: number;
  /** Milliseconds before and after R covered by the beat. */
  preMs: number;
  postMs: number;
  /** Samples: index `pre` is R. */
  pre: number;
  len: number;
  /** Baseline-corrected (PR segment = 0) median beat per usable lead. */
  leads: LeadMap;
  /** Beats that went into the median. */
  nBeats: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Median beat per lead: every full beat of the usual shape is cut around R, levelled, and the median taken sample
 * by sample (robust to a stray beat or noise burst). Needs at least two full beats.
 */
export function medianBeat(set: LeadSet, rhythm: Rhythm): MedianBeat | null {
  const { fs, n } = set;
  const rr = rhythm.rrMedian ?? 0.8;
  const preMs = Math.round(clamp(0.45 * rr, 0.25, 0.5) * 1000);
  const postMs = Math.round(clamp(0.62 * rr, 0.36, 0.62) * 1000);
  const pre = Math.round((preMs / 1000) * fs);
  const post = Math.round((postMs / 1000) * fs);
  const len = pre + post + 1;
  const full = rhythm.beats.filter((b) => b.sample - pre >= 0 && b.sample + post < n);
  const same = full.filter((b) => b.shape === "same");
  const use = same.length >= 2 ? same : full;
  if (use.length < 2) return null;

  // first level: each beat set to zero around 80 ms before R (roughly the PR segment)
  const lvlFrom = pre - Math.round(0.09 * fs);
  const lvlTo = pre - Math.round(0.07 * fs);
  const leads: LeadMap = {};
  for (const [name, x] of Object.entries(set.leads) as [Lead, Float64Array][]) {
    const cut = use.map((b) => {
      const s = x.subarray(b.sample - pre, b.sample + post + 1);
      let lvl = 0;
      for (let i = lvlFrom; i <= lvlTo; i++) lvl += s[i];
      lvl /= lvlTo - lvlFrom + 1;
      return s.map((v) => v - lvl);
    });
    const m = new Float64Array(len);
    const col = new Float64Array(cut.length);
    for (let i = 0; i < len; i++) {
      for (let j = 0; j < cut.length; j++) col[j] = cut[j][i];
      m[i] = median(col);
    }
    leads[name] = m;
  }
  return { fs, preMs, postMs, pre, len, leads, nBeats: use.length };
}

// ---------------------------------------------------------------------------------------------- timings

export type TimingSource = "measured" | "estimated" | "none";

export interface BeatTimings {
  /** ms from R. P is null when no P wave was measured (atrial fibrillation, for one). */
  pOn: number | null;
  pOff: number | null;
  qrsOn: number;
  qrsOff: number;
  tOn: number;
  tOff: number;
  prMs: number | null;
  qrsMs: number;
  qtMs: number;
  rrMs: number | null;
  source: { pr: TimingSource; qrs: TimingSource; qt: TimingSource };
}

/** Typical P wave length; the API does not measure it, so the P loop and the atria use this (capped by the PR). */
export const P_DURATION_MS = 100;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);

/**
 * P/QRS/T boundaries on the median beat. The QRS is found on the median beat's spatial velocity (where it rises above
 * 6% of its peak); the API's measured QRS, PR and QT, when present, set the lengths around that centre.
 */
export function beatTimings(mb: MedianBeat, m: Measurements | null | undefined, rhythm?: Rhythm): BeatTimings {
  const { fs, pre, len } = mb;
  const toMs = (i: number) => ((i - pre) / fs) * 1000;
  const sv = movingMean(spatialVelocity(mb.leads, len, fs), Math.max(1, Math.round(0.01 * fs)));
  const win = Math.round(0.12 * fs);
  let peak = pre;
  for (let i = Math.max(0, pre - win); i < Math.min(len, pre + win); i++) if (sv[i] > sv[peak]) peak = i;
  const thr = 0.06 * sv[peak]; // the fraction the API tuned against GE 12SL (measure.py DEFAULT_PARAMS)
  let on = peak;
  while (on > 0 && sv[on - 1] > thr) on--;
  let off = peak;
  while (off < len - 1 && sv[off + 1] > thr) off++;
  let qrsOn = toMs(on);
  let qrsOff = toMs(off);

  const ok = m?.ok !== false;
  const qrsM = ok ? num(m?.qrs_ms) : null;
  const prM = ok ? num(m?.pr_ms) : null;
  const qtM = ok ? num(m?.qt_ms) : null;
  if (qrsM) {
    const c = (qrsOn + qrsOff) / 2;
    qrsOn = c - qrsM / 2;
    qrsOff = c + qrsM / 2;
  }
  const qrsMs = qrsOff - qrsOn;

  let tOff: number;
  let qtSource: TimingSource;
  if (qtM && qrsOn + qtM < mb.postMs) {
    tOff = qrsOn + qtM;
    qtSource = "measured";
  } else {
    // the T end: where the spatial velocity after the T peak falls back under 15% of it
    const from = off + Math.round(0.08 * fs);
    let tp = Math.min(len - 1, from);
    for (let i = from; i < len; i++) if (sv[i] > sv[tp]) tp = i;
    let e = tp;
    while (e < len - 1 && sv[e] > 0.15 * sv[tp]) e++;
    tOff = Math.min(toMs(e), mb.postMs);
    qtSource = "estimated";
  }
  const qtMs = tOff - qrsOn;
  // the T wave proper starts after the ST segment; a third of the way from J to T end is a fair split for display
  const tOn = qrsOff + (tOff - qrsOff) / 3;

  let pOn: number | null = null;
  let pOff: number | null = null;
  if (prM) {
    pOn = Math.max(-mb.preMs, qrsOn - prM);
    pOff = pOn + Math.min(P_DURATION_MS, Math.max(40, qrsOn - pOn - 30));
  }
  return {
    pOn,
    pOff,
    qrsOn,
    qrsOff,
    tOn,
    tOff,
    prMs: prM ? qrsOn - (pOn as number) : null,
    qrsMs,
    qtMs,
    rrMs: rhythm?.rrMedian ? rhythm.rrMedian * 1000 : num(m?.rr_usual_ms ?? m?.rr_ms),
    source: { pr: prM ? "measured" : "none", qrs: qrsM ? "measured" : "estimated", qt: qtSource },
  };
}

/** Index into the median beat for a time in ms from R. */
export function sampleAt(mb: MedianBeat, ms: number): number {
  return clamp(Math.round(mb.pre + (ms / 1000) * mb.fs), 0, mb.len - 1);
}
