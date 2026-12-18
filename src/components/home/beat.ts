/** The home page's one clock: where a real recording is within its heartbeat, from its R peaks and the typical
 *  beat's measured boundaries. Pure functions, so they can be tested. Nothing here is invented: the timings come
 *  from the stored reading (public/home/recording.json). */

export type Boundaries = { p_on: number; qrs_on: number; qrs_off: number; t_off: number };
export type Recording = {
  source: string;
  fs: number;
  II: string;
  I: string;
  badII: string;
  r: number[];
  m: {
    hr: number; rr: number; pr: number; qrs: number; qt: number; qtcf: number; axis: number;
    unc: { pr: number; qrs: number; qt: number };
    fromR: Boundaries;
  };
  calls: Record<"likely" | "cant" | "unlikely", { code: string; name: string; p: string }[]>;
  bad: { reason?: string; problems?: unknown };
};
export type Phase = "pr" | "qrs" | "stt" | "rest";
export type Beat = {
  d1: number; // ms since the last R peak
  d2: number; // ms to the next R peak (negative)
  key: Phase;
  atria: number; // 0..1 how hard the atria are squeezing
  vent: number; // 0..1 how hard the ventricles are squeezing
  act: { ra: number; la: number; av: number; rv: number; lv: number; ao: number; pa: number; svc: number }; // electrical spread
  beatIdx: number;
};

export const mod = (a: number, n: number) => ((a % n) + n) % n;
export const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const hump = (x: number, a: number, b: number) => (x <= a || x >= b ? 0 : Math.sin((Math.PI * (x - a)) / (b - a)) ** 2);

/** Microvolts stored as little-endian int16, base64 → millivolts. */
export function decodeLead(b64: string): Float32Array {
  const s = atob(b64), u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  const v = new Int16Array(u.buffer), f = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) f[i] = v[i] / 1000;
  return f;
}

export function makeClock(rec: Recording) {
  const N = atob(rec.II).length / 2, T = (N / rec.fs) * 1000;
  const R = rec.r.map((i) => (i / rec.fs) * 1000);
  const RX = [...R.map((r) => r - T), ...R, ...R.map((r) => r + T)]; // the 10 s recording loops; peaks either side
  const B = rec.m.fromR;
  /** Where we are in the beat at time t (ms, unwrapped, the recording looping). */
  function beatAt(t: number): Beat {
    const tm = mod(t, T);
    let prev = -Infinity, next = Infinity, k = 0;
    for (let i = 0; i < RX.length; i++) { if (RX[i] <= tm) { prev = RX[i]; k = i; } else { next = RX[i]; break; } }
    const d1 = tm - prev, d2 = tm - next;
    let key: Phase = "rest";
    if (d2 >= B.qrs_on || d1 <= B.qrs_off) key = "qrs";
    else if (d2 >= B.p_on) key = "pr";
    else if (d1 <= B.t_off) key = "stt";
    return {
      d1, d2, key,
      atria: hump(d2, B.p_on + 50, B.qrs_on + 40), // the squeeze follows the P wave
      vent: sstep(15, 150, d1) * (1 - sstep(B.t_off - 80, B.t_off + 70, d1)), // follows QRS, relaxed by the end of T
      act: {
        ra: hump(d2, B.p_on - 10, B.p_on + 90), la: hump(d2, B.p_on + 30, B.p_on + 130), av: hump(d2, B.p_on + 90, B.qrs_on + 10),
        rv: Math.max(hump(d2, B.qrs_on, 30), hump(d1, -30, B.qrs_off + 10), hump(d1, B.t_off - 200, B.t_off + 20) * 0.35),
        lv: Math.max(hump(d2, B.qrs_on + 10, 40), hump(d1, -20, B.qrs_off + 25), hump(d1, B.t_off - 200, B.t_off + 20) * 0.35),
        ao: 0, pa: 0, svc: 0,
      },
      beatIdx: mod(k, R.length),
    };
  }
  /** The R peak (unwrapped ms) nearest to t. */
  function nearestR(t: number): number {
    const base = Math.floor(t / T) * T; let best = 0, bd = Infinity;
    for (const r of RX) { const a = base + r, d = Math.abs(a - t); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  return { T, R, RX, B, N, beatAt, nearestR };
}
