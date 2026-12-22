/**
 * The ECG paper's own ruler: the grid lines give the tilt (their direction) and the scale (their spacing). Read from
 * a small luminance patch taken at close to full resolution.
 */
import { blur3, type Gray } from "./image";

export interface GridReading {
  /** Degrees the grid is turned in the picture, -45 to 45. */
  angle: number;
  /** 0 to 1: how much of the patch's edges follow two directions at right angles (paper with a grid: high). */
  coherence: number;
  /** Pixels between the strongest repeating lines (5 mm or 1 mm), or null when nothing repeats. */
  spacing: number | null;
  /** 0 to 1: how clearly they repeat. */
  regularity: number;
  /** 0 to 1: the weaker line family's strength over the stronger's (a grid has both; stripes, one). */
  balance: number;
  /** How well both families repeat at five times the spacing (1 mm lines every fifth one bold). */
  fifth: number;
}

/** Direction of the edges, folded to a quarter turn: a grid's two line families agree. */
function direction(g: Gray): { angle: number; coherence: number } {
  const { w, h } = g, d = blur3(g, 2).data; // thin lines are stair-stepped: smooth them before taking directions
  let c = 0, s = 0, tot = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
    const gx = d[i + 1] - d[i - 1], gy = d[i + w] - d[i - w];
    const m2 = gx * gx + gy * gy;
    if (m2 < 1) continue;
    // cos 4t and sin 4t of the gradient's direction, weighted by m2 (no trigonometry per pixel)
    const c2 = (gx * gx - gy * gy) / m2, s2 = (2 * gx * gy) / m2;
    c += m2 * (c2 * c2 - s2 * s2);
    s += m2 * 2 * c2 * s2;
    tot += m2;
  }
  if (tot < 1) return { angle: 0, coherence: 0 };
  return { angle: (Math.atan2(s, c) / 4) * (180 / Math.PI), coherence: Math.hypot(c, s) / tot };
}

/** Mean darkness along the lines at `rad`, one value per pixel across them. */
function profile(g: Gray, rad: number): Float32Array {
  const { w, h, data } = g;
  const n = Math.min(w, h), half = n / 2, cx = w / 2, cy = h / 2;
  const cos = Math.cos(rad), sin = Math.sin(rad);
  const out = new Float32Array(n - 8);
  const reach = Math.floor(half * 0.7);
  for (let k = 0; k < out.length; k++) {
    const u = k + 4 - half;
    let s = 0, m = 0;
    for (let v = -reach; v <= reach; v += 2) {
      const x = Math.round(cx + u * cos - v * sin), y = Math.round(cy + u * sin + v * cos);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      s += data[y * w + x]; m++;
    }
    out[k] = m ? s / m : 0;
  }
  return out;
}

/** Takes out slow changes (shadow, vignette) and evens the size. */
function flatten(p: Float32Array, win: number, even = true): Float32Array {
  const n = p.length, out = new Float32Array(n), cum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + p[i];
  let e = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - win), b = Math.min(n, i + win + 1);
    out[i] = p[i] - (cum[b] - cum[a]) / (b - a);
    e += out[i] * out[i];
  }
  if (!even) return out;
  const sd = Math.sqrt(e / n) || 1;
  // a QRS or a separator stroke must not outweigh twenty grid lines
  for (let i = 0; i < n; i++) out[i] = Math.max(-2.5, Math.min(2.5, out[i] / sd));
  return out;
}

function repeats(p: Float32Array, min: number, max: number): Float32Array {
  const n = p.length, r = new Float32Array(max + 2);
  let e0 = 0;
  for (let i = 0; i < n; i++) e0 += p[i] * p[i];
  if (e0 < 1e-6) return r;
  for (let lag = min - 1; lag <= max + 1; lag++) {
    let s = 0;
    for (let i = 0; i + lag < n; i++) s += p[i] * p[i + lag];
    r[lag] = (s / (n - lag)) / (e0 / n);
  }
  return r;
}

export const MIN_SPACING = 4;

export function readGrid(g: Gray): GridReading {
  const { angle, coherence } = direction(g);
  const rad = (angle * Math.PI) / 180;
  const max = Math.floor(Math.min(g.w, g.h) / 3);
  const prof = [rad, rad + Math.PI / 2].map((a) => profile(g, a));
  const sd = prof.map((p) => { const f = flatten(p, 24, false); let e = 0; for (let i = 0; i < f.length; i++) e += f[i] * f[i]; return Math.sqrt(e / f.length); });
  const balance = Math.max(...sd) > 0 ? Math.min(...sd) / Math.max(...sd) : 0;
  const ac = prof.map((p) => repeats(flatten(p, 24), MIN_SPACING, Math.floor(Math.min(g.w, g.h) / 1.6)));
  // both line families must repeat at the same spacing: text lines and traces do not
  const both = new Float32Array(max + 2);
  for (let i = MIN_SPACING - 1; i <= max + 1; i++) {
    // allow 1 px either way: perspective stretches one direction a little
    const near = (r: Float32Array) => Math.max(r[i - 1] ?? 0, r[i], r[i + 1] ?? 0);
    both[i] = Math.sqrt(Math.max(0, near(ac[0])) * Math.max(0, near(ac[1])));
  }
  let top = 0;
  const peaks: { lag: number; v: number }[] = [];
  for (let i = MIN_SPACING; i <= max; i++) {
    const v = ac[0][i] + ac[1][i], l = ac[0][i - 1] + ac[1][i - 1], r = ac[0][i + 1] + ac[1][i + 1];
    if (v >= l && v > r && both[i] > 0.12) { peaks.push({ lag: i, v: both[i] }); top = Math.max(top, both[i]); }
  }
  if (!peaks.length) return { angle, coherence, spacing: null, regularity: 0, balance, fifth: 0 };
  // the shortest spacing that repeats nearly as well as the best one: its multiples repeat too
  const first = peaks.find((p) => p.v >= 0.6 * top)!;
  const s = (i: number) => ac[0][i] + ac[1][i];
  const a = s(first.lag - 1), b = s(first.lag), c = s(first.lag + 1), den = a - 2 * b + c;
  const spacing = first.lag + (den < -1e-9 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0);
  const k = Math.round(5 * spacing), at = (r: Float32Array) => Math.max(r[k - 1] ?? 0, r[k] ?? 0, r[k + 1] ?? 0);
  return { angle, coherence, spacing, regularity: Math.min(1, first.v), balance, fifth: Math.min(at(ac[0]), at(ac[1])) };
}

/**
 * Pixels per millimetre from a line spacing that may be the 1 mm or the 5 mm grid: whichever is closer to what the
 * page's size suggests (an ECG sheet is about 285 mm long).
 */
export function pxPerMm(spacing: number, sheetLongSidePx: number): number {
  const guess = sheetLongSidePx / 285;
  return [spacing, spacing / 5].reduce((a, b) => (Math.abs(Math.log(b / guess)) < Math.abs(Math.log(a / guess)) ? b : a));
}

/** Could this spacing be the 1 mm, 5 mm or (faint paper) 10 mm rhythm of an ECG grid on a sheet this long? */
export function isEcgGrid(r: GridReading, sheetLongSidePx: number): boolean {
  if (r.spacing === null || r.balance < 0.2) return false;
  const mm = r.spacing / (sheetLongSidePx / 285);
  // a 1 mm grid shows its bold 5 mm lines too: fine stripes and print do not
  if (mm > 0.68 && mm < 1.45) return r.fifth >= 0.1;
  return [5, 10].some((m) => mm > m * 0.68 && mm < m * 1.45);
}
