/** The ladder diagram cardiologists draw under a rhythm strip: a tick for each signal in the upper chambers, a slanted
 *  line for its way down through the node, and a tick for the beat it made. The longer it took, the flatter the line;
 *  one that never got through stops half way. Every point is a time measured in the recording above it. */
import { heartPlan, type AtriaFound, type BeatTimings, type HeartPlan, type PWave, type SeeData } from "@/lib/see";

type Ok = Extract<SeeData, { ok: true }>;
/** One signal: when it set out, when its beat's QRS began (null when it made none), and the heart's plan for it. */
export interface Crossing { on: number; to: number | null; ms: number | null; wave: PWave; plan: HeartPlan; t: BeatTimings; /** seconds: where this beat's R is, or would have been */ r: number }
export interface Signals { list: Crossing[]; /** QRS starts, seconds, with or without a signal of their own */ beats: { on: number; own: boolean }[]; longest: number; lost: number; /** a minute, upper and lower */ upper: number; lower: number }

export function signalsOf(see: Ok, atria: AtriaFound): Signals {
  const { timings, variants, mb, rhythm } = see, win = { start: -mb.preMs, end: mb.postMs }, q = timings.qrsOn;
  const longest = Math.max(...atria.waves.map((w) => w.prMs ?? 0), 120);
  const list = atria.waves.map((wave): Crossing => {
    const pr = wave.prMs ?? longest, pOn = q - pr, t: BeatTimings = { ...timings, pOn, pOff: pOn + Math.min(100, Math.max(50, pr - 40)), prMs: pr };
    return { wave, t, on: wave.on, ms: wave.prMs, to: wave.prMs === null ? null : wave.on + pr / 1000, r: wave.on - pOn / 1000, plan: heartPlan(t, variants, win, wave.beat === null ? "stopped" : "usual") };
  });
  const led = new Set(atria.waves.map((w) => w.beat)), b = rhythm.beats, span = b.length > 1 ? b[b.length - 1].t - b[0].t : 0;
  return {
    list, longest, lost: list.filter((x) => x.to === null).length,
    beats: b.map((x, i) => ({ on: x.t + q / 1000, own: led.has(i) })),
    upper: Math.round(60000 / atria.ppMs), lower: span ? Math.round(((b.length - 1) / span) * 60) : 0,
  };
}

export interface Look { ink: string; accent: string; font: string }
/** Draws the ladder between `top` and `bottom`, inked up to `T` seconds and faint after it. `X` puts a time on the page. */
export function drawLadder(c: CanvasRenderingContext2D, s: Signals, o: { top: number; bottom: number; left: number; right: number; X: (sec: number) => number; T: number; look: Look; times: boolean }) {
  const { top, bottom, X, T, look } = o, H = bottom - top, a1 = top + H * 0.2, n1 = top + H * 0.78;
  const line = (x0: number, y0: number, x1: number, y1: number) => { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); };
  c.lineCap = "round"; c.strokeStyle = look.ink; c.globalAlpha = 0.28; c.lineWidth = 1;
  for (const y of [a1, n1]) line(o.left, y, o.right, y);
  const inView = (t: number) => { const x = X(t); return x > o.left - 90 && x < o.right + 90; };
  for (const x of s.list) {
    if (!inView(x.on)) continue;
    const lost = x.to === null, far = lost ? 0.6 : 1, end = x.to ?? x.on + s.longest / 1000, gone = Math.max(0, Math.min(far, (T - x.on) / (end - x.on)));
    const px = X(x.on), ex = X(end), at = (f: number): [number, number] => [px + (ex - px) * f, a1 + (n1 - a1) * f];
    c.strokeStyle = lost ? look.accent : look.ink; c.lineWidth = 2.2;
    const upper = () => line(px, top, px, a1), down = (f: number) => line(px, a1, ...at(f)), lower = () => line(ex, n1, ex, bottom);
    const bar = () => { const [bx, by] = at(far); c.lineWidth = 3.4; line(bx - 9, by, bx + 9, by); c.lineWidth = 2.2; };
    c.globalAlpha = 0.3; upper(); down(far); if (lost) bar(); else lower();
    c.globalAlpha = 1; if (T >= x.on) { upper(); if (gone > 0) down(gone); if (gone >= far) { if (lost) bar(); else lower(); } }
    if (o.times && x.ms !== null) { const [mx, my] = at(0.5); c.font = look.font; c.fillStyle = look.ink; c.textAlign = "left"; c.textBaseline = "middle"; c.globalAlpha = gone >= 1 ? 1 : 0.35; c.fillText(String(x.ms), mx + 9, my - 3); }
  }
  c.strokeStyle = look.ink; c.lineWidth = 2.2;
  for (const b of s.beats) if (!b.own && inView(b.on)) { c.globalAlpha = T >= b.on ? 1 : 0.3; line(X(b.on), n1, X(b.on), bottom); }
  c.globalAlpha = 1;
}

/** The same thing in words, for the text beside the drawing and for screen readers. */
export const crossingWords = (x: Crossing, i: number) => `Signal ${i + 1}: ${x.ms === null ? "no beat followed" : `${x.ms} ms, then a beat`}`;
