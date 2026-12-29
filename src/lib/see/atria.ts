/**
 * Every P wave in a recording, one by one: the ones that lead a beat, and the ones no beat follows. A median beat can't
 * show either, because it averages the beats together. Needed for anything between the atria and the ventricles: how
 * long each signal took to cross, and whether it crossed at all.
 *
 * How: take the usual beat's own QRS and T out of the trace, learn how this heart's P wave points across all the leads,
 * then look along the whole recording for the same thing. Checked against the P waves cardiologists marked in 675 public
 * ECGs (scripts/check-atria.mjs); the numbers are in atria-check.json. Built for eight leads or more: on two-lead tapes
 * it finds about half, and a T wave can pass for a P wave (buildSee keeps it away from those).
 *
 * Pure functions, no DOM. Times are seconds from the start of the recording.
 */
import { median, type BeatTimings, type Lead, type LeadSet, type MedianBeat, type Rhythm } from "./signal";

export interface PWave {
  /** Its middle, and where it starts. */
  t: number;
  on: number;
  /** Which beat (index into rhythm.beats) it led to; null when none followed. */
  beat: number | null;
  /** This one beat's PR, ms: from the start of the P wave to the start of the QRS. */
  prMs: number | null;
}
export interface AtriaFound { ok: true; waves: PWave[]; /** the usual gap from one P wave to the next, ms */ ppMs: number; /** beats with a P wave of their own, of those with room for one */ led: number; asked: number;
  /** How the way through behaves around the lost ones: the same each time, or longer and longer until one is lost. null:
   *  neither, as when the chambers beat on their own and a P wave stands before a beat by chance. */
  way: "same" | "growing" | null; /** the most lost in a row */ row: number }
/** no-p: too few beats have a P wave that looks like the others (fibrillation, or too much noise to say). */
export type Atria = AtriaFound | { ok: false; problem: "few-beats" | "no-p" };

const HALF = 0.04, FLANK = 0.07;     // a P wave is about 100 ms wide: its middle, against what lies on both sides
const REACH = 0.42, NEAR = 0.05;     // its middle is this far before the QRS starts, at most and at least (seconds)
const ENOUGH = 0.75;                 // this share of beats must have one
const LIKE = 0.6, TALL = 0.45, CLEAR = 3; // how alike in direction, how tall beside the usual one, how far above the noise

/** Running total, for the mean over any stretch. */
function sums(x: Float64Array): Float64Array {
  const s = new Float64Array(x.length + 1);
  for (let i = 0; i < x.length; i++) s[i + 1] = s[i] + x[i];
  return s;
}
const meanOf = (s: Float64Array, a: number, b: number) => { const i = Math.max(0, Math.min(s.length - 2, a)), j = Math.min(s.length - 1, Math.max(i + 1, b)); return (s[j] - s[i]) / (j - i); };
const spreadOf = (v: number[]) => 1.4826 * median(v.map(Math.abs)) || 1e-6;

const SAME = 40, SLACK = 20;          // ms: crossing times this close are one time; a step back this small is still no step back
function wayThrough(waves: PWave[]): Pick<AtriaFound, "way" | "row"> {
  const runs: number[][] = [[]]; let row = 0, now = 0;
  for (const w of waves) {
    if (w.prMs === null) { row = Math.max(row, ++now); if (runs[runs.length - 1].length) runs.push([]); } else { now = 0; runs[runs.length - 1].push(w.prMs); }
  }
  const all = runs.flat(), full = runs.filter((r) => r.length);
  if (Math.max(...all) - Math.min(...all) <= SAME) return { way: "same", row };
  const climbs = full.every((r) => r.every((v, i) => !i || v >= r[i - 1] - SLACK)), resets = full.every((r, i) => !i || r[0] <= full[i - 1][full[i - 1].length - 1] + SLACK);
  return { way: climbs && resets && full.some((r) => r[r.length - 1] - r[0] > SAME) ? "growing" : null, row };
}

/** Each lead with the usual beat's QRS and T taken out, so a P wave that lands on a T wave shows too. */
function withoutBeats(set: LeadSet, rhythm: Rhythm, mb: MedianBeat, t: BeatTimings): Float64Array[] {
  const { fs, n } = set, at = (ms: number) => Math.round((ms / 1000) * fs);
  const a = Math.max(-mb.pre, at(t.qrsOn - 14)), b = Math.min(mb.len - 1 - mb.pre, at(t.tOff + 40));
  return (Object.keys(mb.leads) as Lead[]).map((name) => {
    const m = mb.leads[name]!, x = set.leads[name]!, y = Float64Array.from(x), lo = m[mb.pre + a], hi = m[mb.pre + b];
    for (const beat of rhythm.beats) {
      const r = beat.sample, i0 = Math.max(0, r + a), i1 = Math.min(n - 1, r + b);
      // an odd beat has a shape of its own: a straight line there, so nothing is looked for on it
      if (beat.shape === "same") for (let i = i0; i <= i1; i++) y[i] -= m[mb.pre + i - r] - (lo + ((hi - lo) * (i - r - a)) / (b - a));
      else for (let i = i0; i <= i1; i++) y[i] = x[i0] + ((x[i1] - x[i0]) * (i - i0)) / Math.max(1, i1 - i0);
    }
    return y;
  });
}

export function findAtria(set: LeadSet, rhythm: Rhythm, mb: MedianBeat, t: BeatTimings): Atria {
  const { fs, n } = set, S = (sec: number) => Math.round(sec * fs), beats = rhythm.beats;
  if (beats.length < 3) return { ok: false, problem: "few-beats" };
  const y = withoutBeats(set, rhythm, mb, t), L = y.length;
  const h = S(HALF), k = S(HALF + FLANK);
  const humps = (x: Float64Array) => { const s = sums(x), r = new Float64Array(n); for (let i = k; i < n - k; i++) r[i] = meanOf(s, i - h, i + h) - (meanOf(s, i - k, i - h) + meanOf(s, i + h, i + k)) / 2; return r; };
  const bump = y.map(humps);
  const start = beats.map((b) => b.sample + S(t.qrsOn / 1000)), end = beats.map((b) => b.sample + S(t.qrsOff / 1000));
  // how much each lead moves about by itself, away from the beats
  const calm: number[] = [];
  for (let i = k, b = 0; i < n - k; i += Math.max(1, S(0.01))) { while (b < beats.length - 1 && i > end[b]) b++; if (i < start[b] - S(0.02) || i > end[b] + S(0.02)) calm.push(i); }
  const noise = bump.map((r) => Math.max(1e-4, spreadOf(calm.map((i) => r[i]))));

  // where each beat's P wave may be: after the last beat's QRS, before this one's
  const room = beats.map((_, i) => ({ from: Math.max(k, start[i] - S(REACH), i ? end[i - 1] + S(0.1) : 0), to: start[i] - S(NEAR) }));
  const asked = room.map((r, i) => ({ ...r, i })).filter((r) => r.to - r.from > S(0.06) && start[r.i] - S(0.2) > 0);
  if (asked.length < 3) return { ok: false, problem: "few-beats" };
  const best = (score: (i: number) => number, from: number, to: number) => { let at = from, v = -Infinity; for (let i = from; i <= to; i++) { const s = score(i); if (s > v) { v = s; at = i; } } return at; };

  // learn the direction: first wherever something stands out, then wherever it looks like the others
  let picks = asked.map((r) => best((i) => { let e = 0; for (let l = 0; l < L; l++) e += (bump[l][i] / noise[l]) ** 2; return e; }, r.from, r.to));
  let dir = new Float64Array(L);
  const along = new Float64Array(n);
  for (let round = 0; round < 4; round++) {
    dir = Float64Array.from(bump, (r, l) => median(picks.map((i) => r[i])) / noise[l]);
    const size = Math.hypot(...Array.from(dir)) || 1;
    for (let i = 0; i < n; i++) { let s = 0; for (let l = 0; l < L; l++) s += (bump[l][i] / noise[l]) * dir[l]; along[i] = s / size; }
    picks = asked.map((r) => best((i) => along[i], r.from, r.to));
  }
  const size = Math.hypot(...Array.from(dir)) || 1;
  const like = (i: number) => { let e = 0; for (let l = 0; l < L; l++) e += (bump[l][i] / noise[l]) ** 2; return e > 0 ? along[i] / Math.sqrt(e) : 0; };
  const usual = median(picks.map((i) => along[i])), hum = spreadOf(calm.map((i) => along[i]));
  const isOne = (i: number) => along[i] >= TALL * usual && along[i] >= CLEAR * hum && like(i) >= LIKE;
  const led = asked.map((r, j) => ({ i: r.i, at: picks[j] })).filter((p) => isOne(p.at));
  if (led.length < ENOUGH * asked.length || size === 0) return { ok: false, problem: "no-p" };

  // the start of one: back along the learned direction until it has come down to the line before it
  const flat = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let l = 0; l < L; l++) s += (y[l][i] / noise[l]) * dir[l]; flat[i] = s / size; }
  const run = sums(flat), near = S(0.008), P = (i: number) => meanOf(run, i - near, i + near + 1);
  const onset = (c: number) => {
    const top = best(P, Math.max(near, c - S(0.03)), Math.min(n - near - 2, c + S(0.03))), base = meanOf(run, top - S(0.14), top - S(0.09));
    let i = top; while (i > near && i > top - S(0.11) && P(i) - base > 0.12 * (P(top) - base)) i--;
    return i;
  };

  const waves: PWave[] = led.map((p) => { const on = onset(p.at) / fs; return { t: p.at / fs, on, beat: p.i, prMs: Math.round((start[p.i] / fs - on) * 1000) }; });

  // the ones no beat followed: alike, clear of the others, and in step with them. One that comes early is an extra beat
  // of the atria that found the way still closed, which is something else
  const taken = waves.map((w) => w.t).sort((a, b) => a - b), gaps = taken.slice(1).map((v, i) => v - taken[i]).sort((a, b) => a - b);
  const lone: number[] = [], raw = (Object.keys(mb.leads) as Lead[]).map((name) => humps(set.leads[name]!));
  const seen = (i: number) => { let s = 0, e = 0; for (let l = 0; l < L; l++) { const v = raw[l][i] / noise[l]; s += v * dir[l]; e += v * v; } return { tall: s / size, like: e > 0 ? s / size / Math.sqrt(e) : 0 }; };
  // T waves change a little from beat to beat, and where one is tall, a little is as tall as a P wave
  const tEnd = t.tOff / 1000 + 0.06, onT = (i: number) => beats.some((x, j) => i > end[j] && i < x.sample + S(tEnd));
  // and a T wave at the very start may belong to a beat from before the recording
  const before = beats[0].t - median(beats.slice(1).map((x, j) => x.t - beats[j].t));
  for (let i = k + 1; i < n - k - 1; i++) {
    if (!(along[i] >= along[i - 1] && along[i] > along[i + 1] && isOne(i))) continue;
    const at = i / fs, b = beats.findIndex((_, j) => start[j] > i);
    if (at + REACH + 0.1 > set.seconds || taken.some((v) => Math.abs(v - at) < 0.24)) continue;
    if (beats.some((x, j) => i > start[j] - S(0.03) && i < end[j] + S(x.shape === "same" ? 0.06 : 0.36))) continue;
    if (b >= 0 && start[b] - i < S(NEAR)) continue;
    if (before < 0 && at < before + tEnd) continue;
    if (onT(i) && along[i] < 0.6 * Math.abs(seen(i).tall - along[i])) continue;
    if (lone.length && at - lone[lone.length - 1] < 0.24) { if (along[i] > along[Math.round(lone[lone.length - 1] * fs)]) lone[lone.length - 1] = at; continue; }
    lone.push(at);
  }
  const all = [...taken, ...lone].sort((a, b) => a - b), steps = all.slice(1).map((v, i) => v - all[i]);
  const short = steps.slice().sort((a, b) => a - b)[Math.floor(steps.length * 0.2)] ?? 0, pp = median(steps.filter((s) => s <= 1.3 * short)) || gaps[0] || 0;
  const inStep = (gap: number | undefined) => gap === undefined || [1, 2].some((m) => Math.abs(gap / pp - m) <= 0.17 * m);
  const kept = lone.filter((at) => { const j = all.indexOf(at); return inStep(j ? steps[j - 1] : undefined) && inStep(steps[j]); });
  // the same step must also explain the P waves that did lead a beat, and pauses of one length must tell one story:
  // if most gaps this long hold no lone P wave, the few that seem to are noise
  const plain = all.slice(1).map((v, i) => [all[i], v]).filter(([p, q]) => !lone.includes(p) && !lone.includes(q)).map(([p, q]) => q - p);
  const steady = plain.length < 2 || plain.filter(inStep).length >= 0.5 * plain.length;
  const rr = beats.slice(1).map((b, i) => ({ a: beats[i].t, b: b.t, holds: kept.some((at) => at > beats[i].t && at < b.t) }));
  for (const at of steady ? kept : []) {
    const own = rr.find((g) => at > g.a && at < g.b), same = own ? rr.filter((g) => Math.abs((g.b - g.a) / (own.b - own.a) - 1) <= 0.12) : [];
    if (same.filter((g) => g.holds).length >= 0.6 * same.length) waves.push({ t: at, on: onset(Math.round(at * fs)) / fs, beat: null, prMs: null });
  }
  waves.sort((a, b) => a.t - b.t);

  // one that always falls on the same spot of the T wave was taken out with the usual beat. Between two beats that
  // already have a lost one in plain sight, if two P waves stand exactly two steps apart, look for the one between them
  // in the trace itself. Never without one in plain sight: a T wave halfway between two P waves would pass for a P wave
  // lost in every beat, and nothing in the trace could tell the two apart
  if (waves.some((w) => w.beat === null)) {
    const more: PWave[] = [];
    for (let j = 1; j < waves.length; j++) {
      const a = waves[j - 1].t, gap = waves[j].t - a;
      if (Math.abs(gap / pp - 2) > 0.2) continue;
      const mid = a + gap / 2, next = beats.findIndex((x) => x.t > mid), from = next > 0 ? beats[next - 1].t : -1, to = next < 0 ? set.seconds : beats[next].t;
      if (!waves.some((w) => w.beat === null && w.t > from && w.t < to)) continue;
      const c = best((i) => seen(i).tall, S(a + gap / 2 - 0.05), S(a + gap / 2 + 0.05)), v = seen(c);
      if (v.like < LIKE || v.tall < TALL * usual || beats.some((_, b) => c > start[b] - S(0.03) && c < end[b] + S(0.06))) continue;
      more.push({ t: c / fs, on: c / fs - (waves[j].t - waves[j].on), beat: null, prMs: null });
    }
    waves.push(...more); waves.sort((a, b) => a.t - b.t);
  }
  return { ok: true, waves, ppMs: Math.round(pp * 1000), led: led.length, asked: asked.length, ...wayThrough(waves) };
}
