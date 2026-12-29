/**
 * How far apart two small sets of readings are, and how sure that is: the arithmetic behind heart experiments.
 *
 *   groups  the two sides were recorded on different days: Welch's interval, which does not assume they vary alike
 *   pairs   one of each on every day: Student's interval on the day-by-day differences
 *
 * One rule decides the wording: a difference is called only when its 95% interval leaves zero out. No imports, so
 * scripts/make-experiment-data.mjs tests this very file on real heartbeats.
 */
export interface Gap {
  /** Mean of the first side minus mean of the second, and its 95% interval. */
  gap: number; lo: number; hi: number;
  /** The mean of each side. */
  a: number; b: number;
  df: number;
}

/** A rate is kept to the nearest whole beat, so five equal readings still aren't perfectly equal: never less than this. */
export const ROUNDING = 1 / 12;

export const mean = (v: readonly number[]) => v.reduce((s, x) => s + x, 0) / v.length;
export function variance(v: readonly number[]): number {
  const m = mean(v);
  return v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1);
}

// ── Student's t ──────────────────────────────────────────────────

function lnGamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  const t = x + 5.5;
  let s = 1.000000000190015;
  for (let i = 0; i < 6; i++) s += c[i] / (x + 1 + i);
  return (x + 0.5) * Math.log(t) - t + Math.log((2.5066282746310005 * s) / x);
}

/** The regularised incomplete beta function, by its continued fraction (Lentz). */
function beta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x > (a + 1) / (a + b + 2)) return 1 - beta(1 - x, b, a);
  const tiny = 1e-30;
  let c = 1, d = 1 / Math.max(tiny, Math.abs(1 - ((a + b) * x) / (a + 1))) * Math.sign(1 - ((a + b) * x) / (a + 1) || 1), h = d;
  for (let m = 1; m < 300; m++) {
    const step = (n: number) => {
      d = 1 + n * d; c = 1 + n / c;
      if (Math.abs(d) < tiny) d = tiny;
      if (Math.abs(c) < tiny) c = tiny;
      d = 1 / d;
      h *= d * c;
      return d * c;
    };
    step((m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)));
    const last = step((-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1)));
    if (Math.abs(last - 1) < 1e-14) break;
  }
  return (h * Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x))) / a;
}

export function tCdf(t: number, df: number): number {
  const tail = beta(df / (df + t * t), df / 2, 0.5) / 2;
  return t > 0 ? 1 - tail : tail;
}

/** The t that leaves `p` of the curve below it (p above one half). */
export function tAt(p: number, df: number): number {
  let lo = 0, hi = 2;
  while (tCdf(hi, df) < p) hi *= 2;
  for (let i = 0; i < 80; i++) {
    const m = (lo + hi) / 2;
    if (tCdf(m, df) < p) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

// ── the two intervals ────────────────────────────────────────────

export function groups(x: readonly number[], y: readonly number[]): Gap | null {
  if (x.length < 2 || y.length < 2) return null;
  const a = mean(x), b = mean(y);
  const u = Math.max(variance(x), ROUNDING) / x.length, v = Math.max(variance(y), ROUNDING) / y.length;
  const df = (u + v) ** 2 / (u ** 2 / (x.length - 1) + v ** 2 / (y.length - 1));
  const half = tAt(0.975, df) * Math.sqrt(u + v);
  return { gap: a - b, lo: a - b - half, hi: a - b + half, a, b, df };
}

/** `x[i]` and `y[i]` were recorded on the same day. */
export function pairs(x: readonly number[], y: readonly number[]): Gap | null {
  if (x.length < 2 || x.length !== y.length) return null;
  const d = x.map((v, i) => v - y[i]), gap = mean(d), df = d.length - 1;
  const half = tAt(0.975, df) * Math.sqrt(Math.max(variance(d), 2 * ROUNDING) / d.length);
  return { gap, lo: gap - half, hi: gap + half, a: mean(x), b: mean(y), df };
}

/** The one rule: "higher" or "lower" only when the interval leaves zero out. */
export function called(g: Gap): "higher" | "lower" | null {
  return g.lo > 0 ? "higher" : g.hi < 0 ? "lower" : null;
}
