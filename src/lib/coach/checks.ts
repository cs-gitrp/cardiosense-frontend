/**
 * The camera coach's classical checks: is there a page, is it whole, near enough, level, sharp, still, evenly lit and
 * free of glare? Pure functions on small pictures, so every check is tested on damaged pages with known answers.
 *
 * Each check gives a value in its own unit, a score from 0 (hopeless) to 1 (no complaint) and `ok`: good enough to
 * capture by itself. None of this says how accurate the reading will be; that is the learned model's job (score.ts).
 */
import { area, blur3, halve, homography, hugQuad, hull, insideQuad, largestBlob, luma, morph, otsu, project, quantile, shrink, type Gray, type Pt, type Quad, type Rgba } from "./image";
import { isEcgGrid, pxPerMm, readGrid, type GridReading } from "./grid";
import { leadCells, type CoachLayout, type Lead } from "./layouts";

export type CheckName = "page" | "whole" | "upright" | "near" | "level" | "steady" | "light" | "shadow" | "glare" | "sharp";
export interface Check { value: number | null; score: number; ok: boolean }

/** Where each check starts to complain (score 1) and where it is hopeless (score 0); `ok` at or above OK_SCORE. */
export const OK_SCORE = 0.5;
export const LIMITS = {
  /** sheet's longer side as a share of the picture's longer side it lies along */
  near: { good: 0.82, bad: 0.42 },
  /** degrees the sheet is turned from square */
  turn: { good: 4, bad: 20 },
  /** how unequal opposite sides are (0.1 = 10%): the camera is looking from an angle */
  skew: { good: 0.06, bad: 0.34 },
  /** picture widths per second the view moves */
  steady: { good: 0.03, bad: 0.30 },
  /** the paper's brightness, 0 to 255 */
  light: { good: 115, bad: 45 },
  /** darkest tenth of the paper over its brightest tenth */
  shadow: { good: 0.62, bad: 0.22 },
  /** share of the sheet washed out */
  glare: { good: 0.004, bad: 0.06 },
  /** fine detail over coarse detail in the patches (see sharpness) */
  sharp: { good: 3.0, bad: 1.2 },
} as const;

export const ramp = (v: number, { good, bad }: { good: number; bad: number }) => Math.max(0, Math.min(1, (v - bad) / (good - bad)));
const check = (value: number | null, score: number): Check => ({ value, score, ok: score >= OK_SCORE });

// ── the sheet's outline ──────────────────────────────────────────

export interface FoundPage {
  /** Corners in fractions of the picture, clockwise from the top left as seen. */
  quad: Quad;
  /** 0 to 1: how well the outline fits a four-sided sheet with edges all round. */
  fit: number;
  /** Which sides run off the picture: top, right, bottom, left. */
  cut: [boolean, boolean, boolean, boolean];
}

function fitMask(bits: Uint8Array, w: number, h: number, grad: Float32Array): FoundPage | null {
  // close the gaps grid lines and traces leave, then drop specks
  let m = morph(bits, w, h, true, 1);
  m = morph(m, w, h, false, 2);
  m = morph(m, w, h, true, 1);
  const blob = largestBlob(m, w, h);
  if (!blob || blob.area < 0.06 * w * h) return null;
  const edge: Pt[] = [];
  for (let y = 0; y < h; y++) if (blob.left[y] >= 0) edge.push([blob.left[y], y], [blob.right[y] + 1, y], [blob.left[y], y + 1], [blob.right[y] + 1, y + 1]);
  const q = hugQuad(hull(edge));
  if (!q) return null;
  const qa = area(q);
  if (qa < 0.08 * w * h || qa > 1.6 * w * h) return null;
  const fill = Math.min(1, blob.area / qa);
  const cut: FoundPage["cut"] = [false, false, false, false];
  let support = 0, sides = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
    let on = 0, off = 0;
    const N = 24;
    for (let k = 1; k < N; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / N, y = a[1] + ((b[1] - a[1]) * k) / N;
      if (x < 2.5 || y < 2.5 || x > w - 2.5 || y > h - 2.5) { off++; continue; }
      let best = 0;
      for (let t = -2; t <= 2; t++) {
        const xi = Math.round(x + nx * t), yi = Math.round(y + ny * t);
        if (xi > 0 && yi > 0 && xi < w - 1 && yi < h - 1) best = Math.max(best, grad[yi * w + xi]);
      }
      if (best > 9) on++;
    }
    const seen = N - 1 - off;
    if (off > 0.35 * (N - 1)) cut[i] = true;
    if (seen > 4) { support += on / seen; sides++; }
  }
  const fit = Math.max(0, (fill - 0.6) / 0.4) * (sides ? support / sides : 0.6);
  return { quad: q.map(([x, y]) => [x / w, y / h]) as Quad, fit, cut };
}

/**
 * The sheet of paper in the picture: the most sheet-like of three guesses (brighter than the rest; less coloured
 * than the rest; unlike the picture's border).
 */
export function findPage(full: Rgba): FoundPage | null {
  const im = halve(full), { w, h, data: d } = im, n = w * h; // print averages away, and it is four times less work
  const g = blur3(luma(im), 1);
  const planes: Float32Array[] = [g.data];
  const pale = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) {
    const lo = Math.min(d[j], d[j + 1], d[j + 2]), hi = Math.max(d[j], d[j + 1], d[j + 2]);
    pale[i] = hi ? 255 * (lo / hi) ** 2 : 0;
  }
  planes.push(blur3({ w, h, data: pale }, 1).data);
  const rim: number[][] = [[], [], []];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (x < 3 || y < 3 || x >= w - 3 || y >= h - 3) for (let c = 0; c < 3; c++) rim[c].push(d[(y * w + x) * 4 + c]);
  const mid = rim.map((v) => quantile(v, 0.5));
  const unlike = new Float32Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) unlike[i] = Math.min(255, Math.hypot(d[j] - mid[0], d[j + 1] - mid[1], d[j + 2] - mid[2]));
  planes.push(blur3({ w, h, data: unlike }, 1).data);
  let best: FoundPage | null = null, bestScore = 0;
  const attempt = (p: Float32Array, t: number, grad: Float32Array) => {
    const bits = new Uint8Array(n);
    for (let i = 0; i < n; i++) bits[i] = p[i] >= t ? 1 : 0;
    const f = fitMask(bits, w, h, grad);
    if (!f) return;
    // a sheet seen whole beats one that runs off the picture; of two good outlines the larger is the sheet, the
    // smaller its brightly lit part
    const score = f.fit * (1 - 0.15 * f.cut.filter(Boolean).length) * (0.6 + 0.4 * Math.sqrt(Math.min(1, area(f.quad))));
    if (score > bestScore) { best = f; bestScore = score; }
  };
  planes.forEach((p, k) => {
    const { t, separation } = otsu(p);
    if (separation < 0.35) return;
    const grad = new Float32Array(n);
    for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) grad[i] = Math.hypot(p[i + 1] - p[i - 1], p[i + w] - p[i - w]);
    attempt(p, t, grad);
    if (k === 1) return;
    // a shadow across the sheet puts its dark part with the desk: cut the darker half once more
    const low = p.filter((v) => v < t);
    if (low.length < 0.1 * n) return;
    const o = otsu(low);
    if (o.separation > 0.5) attempt(p, o.t, grad);
  });
  const found = best as FoundPage | null;
  // an outline that runs off three or four sides is the picture's own edge, not a sheet's
  return found && found.fit >= 0.3 && found.cut.filter(Boolean).length < 3 ? found : null;
}

const side = (a: Pt, b: Pt, w: number, h: number) => Math.hypot((b[0] - a[0]) * w, (b[1] - a[1]) * h);

export interface Pose { near: number; skew: number; turn: number; tall: boolean; longSidePx: number }

/** How the sheet lies: its share of the picture, how unequal its sides are, how far it is turned, taller than wide. */
export function pose(q: Quad, w: number, h: number): Pose {
  const t = side(q[0], q[1], w, h), r = side(q[1], q[2], w, h), b = side(q[3], q[2], w, h), l = side(q[0], q[3], w, h);
  const across = (t + b) / 2, down = (l + r) / 2;
  const skew = Math.max(Math.abs(t - b) / Math.max(t, b, 1), Math.abs(l - r) / Math.max(l, r, 1));
  const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
  const near = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const ang = (a: Pt, c: Pt) => (Math.atan2((c[1] - a[1]) * h, (c[0] - a[0]) * w) * 180) / Math.PI;
  return { near, skew, turn: (ang(q[0], q[1]) + ang(q[3], q[2])) / 2, tall: down > across * 1.12, longSidePx: Math.max(across, down) };
}

// ── sharpness ────────────────────────────────────────────────────

function edgeEnergy(g: Gray): { sum: number; n: number } {
  const { w, h, data: d } = g;
  let sum = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
    const l = 4 * d[i] - d[i - 1] - d[i + 1] - d[i - w] - d[i + w];
    sum += l * l; n++;
  }
  return { sum, n };
}

/**
 * Sensor noise variance, from a filter that straight print (grid lines, baselines) cancels in (Immerkaer 1996), in
 * the calmer blocks of the patch.
 */
function noiseVariance(g: Gray): number {
  const { w, h, data: d } = g, B = 16, out: number[] = [];
  for (let y = 1; y + B < h; y += B) for (let x = 1; x + B < w; x += B) {
    let s = 0;
    for (let j = y; j < y + B; j++) for (let i = x, p = j * w + x; i < x + B; i++, p++) {
      const v = d[p - w - 1] - 2 * d[p - w] + d[p - w + 1] - 2 * d[p - 1] + 4 * d[p] - 2 * d[p + 1] + d[p + w - 1] - 2 * d[p + w] + d[p + w + 1];
      s += v * v;
    }
    out.push(s / (B * B) / 36);
  }
  out.sort((a, b) => a - b);
  return out.length ? out[Math.floor(out.length * 0.4)] : 0;
}
/** What white noise of variance 1 leaves in the Laplacian, before and after the 3 x 3 blur. */
const NOISE_SHARP = 20, NOISE_SOFT = 36 / 81;

/**
 * The variance of the Laplacian, made independent of what is printed: the picture's own over the same picture's after
 * a light blur. Fine lines in focus lose most of it (high ratio); lines already soft lose little (near 1).
 */
export function sharpness(g: Gray): number | null {
  const soft = blur3(g, 1);
  const a = edgeEnergy(g), b = edgeEnergy(soft);
  const nv = noiseVariance(g);
  const va = a.sum / a.n - NOISE_SHARP * nv, vb = b.sum / b.n - NOISE_SOFT * nv;
  if (b.sum / b.n < 1.0 || vb < 0.5) return null; // nothing printed here to judge by
  return Math.max(0, va) / vb;
}

// ── light on the sheet ───────────────────────────────────────────

export const TILES_X = 24, TILES_Y = 18;

export interface LightReading {
  /** The paper's typical brightness, 0 to 255. */
  level: number;
  /** Darkest tenth of the sheet over its brightest tenth. */
  evenness: number;
  /** Share of the sheet washed out, and which tiles (TILES_X x TILES_Y over the sheet, row by row). */
  glare: number;
  tiles: Uint8Array;
}

/**
 * Looks at the sheet in a grid of tiles. A tile is washed out when almost all of it is at the top of the scale while
 * the sheet as a whole is not, and the print has gone from it.
 */
export function readLight(g: Gray, quad: Quad): LightReading {
  const px = quad.map(([x, y]) => [x * g.w, y * g.h]) as Quad;
  const H = homography([[0, 0], [1, 0], [1, 1], [0, 1]], px);
  const tiles = new Uint8Array(TILES_X * TILES_Y);
  const mean = new Float32Array(tiles.length).fill(-1), spread = new Float32Array(tiles.length), top = new Float32Array(tiles.length);
  if (!H) return { level: 0, evenness: 1, glare: 0, tiles };
  const S = 5;
  for (let r = 0; r < TILES_Y; r++) for (let c = 0; c < TILES_X; c++) {
    let s = 0, ss = 0, n = 0, hi = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const [x, y] = project(H, [(c + (i + 0.5) / S) / TILES_X, (r + (j + 0.5) / S) / TILES_Y]);
      const xi = Math.floor(x), yi = Math.floor(y);
      if (xi < 0 || yi < 0 || xi >= g.w || yi >= g.h) continue;
      const v = g.data[yi * g.w + xi];
      s += v; ss += v * v; n++;
      if (v >= 248) hi++;
    }
    if (n < (S * S) / 2) continue;
    const k = r * TILES_X + c;
    mean[k] = s / n;
    spread[k] = Math.sqrt(Math.max(0, ss / n - (s / n) ** 2));
    top[k] = hi / n;
  }
  const seen = Array.from(mean.keys()).filter((k) => mean[k] >= 0);
  if (!seen.length) return { level: 0, evenness: 1, glare: 0, tiles };
  const vals = seen.map((k) => mean[k]);
  const level = quantile(vals, 0.5), lo = quantile(vals, 0.1), hi = quantile(vals, 0.9);
  const usual = quantile(seen.filter((k) => top[k] < 0.5).map((k) => spread[k] * 10), 0.5) / 10;
  let n = 0;
  if (level < 246) for (const k of seen) if (top[k] >= 0.75 && mean[k] > level + 8 && spread[k] <= Math.max(1.5, usual * 0.6)) { tiles[k] = 1; n++; }
  // a lone bright tile is usually blank paper or a reflection too small to matter
  if (n < 2) { tiles.fill(0); n = 0; }
  return { level, evenness: hi > 0 ? lo / hi : 1, glare: n / seen.length, tiles };
}

/** The leads whose cells the glare covers by at least `share`. Cells and sheet in fractions of the picture. */
export function glareLeads(light: LightReading, sheet: Quad, layout: CoachLayout, block: Quad, share = 0.12): Lead[] {
  if (!light.glare) return [];
  const H = homography([[0, 0], [1, 0], [1, 1], [0, 1]], sheet);
  if (!H) return [];
  const centres: { p: Pt; on: boolean }[] = [];
  for (let r = 0; r < TILES_Y; r++) for (let c = 0; c < TILES_X; c++) centres.push({ p: project(H, [(c + 0.5) / TILES_X, (r + 0.5) / TILES_Y]), on: light.tiles[r * TILES_X + c] === 1 });
  return leadCells(layout, block).filter(({ quad }) => {
    let all = 0, hit = 0;
    for (const { p, on } of centres) if (insideQuad(quad, p[0], p[1])) { all++; if (on) hit++; }
    return all > 0 && hit / all >= share;
  }).map((c) => c.lead);
}

// ── steadiness ───────────────────────────────────────────────────

/** Row and column sums of a small picture: enough to see how far the view slid since the last one. */
export interface Glance { cols: Float32Array; rows: Float32Array; w: number; h: number }

export function glance(g: Gray): Glance {
  const s = shrink(g, 2), cols = new Float32Array(s.w), rows = new Float32Array(s.h);
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const v = s.data[y * s.w + x]; cols[x] += v / s.h; rows[y] += v / s.w; }
  return { cols, rows, w: s.w, h: s.h };
}

function slide(a: Float32Array, b: Float32Array, reach: number): number {
  const n = a.length;
  const diff = (v: Float32Array) => { const o = new Float32Array(n - 1); for (let i = 0; i < n - 1; i++) o[i] = v[i + 1] - v[i]; return o; };
  const p = diff(a), q = diff(b);
  const cost = (k: number) => {
    let s = 0, m = 0;
    for (let i = Math.max(0, -k); i < Math.min(n - 1, n - 1 - k); i++) { const e = p[i] - q[i + k]; s += e * e; m++; }
    return m ? s / m : Infinity;
  };
  let best = Infinity, at = 0;
  for (let r = 0; r <= reach; r++) for (const k of r ? [-r, r] : [0]) { const c = cost(k); if (c < best * 0.98) { best = c; at = k; } }
  const l = cost(at - 1), c = best, r = cost(at + 1), den = l - 2 * c + r;
  return at + (Number.isFinite(den) && den > 1e-9 ? Math.max(-0.5, Math.min(0.5, (0.5 * (l - r)) / den)) : 0);
}

/** Picture widths per second the view moved between two glances `ms` apart. */
export function movement(a: Glance, b: Glance, ms: number): number {
  if (a.w !== b.w || a.h !== b.h || ms <= 0) return 1;
  const reach = Math.round(a.w * 0.12);
  return (Math.hypot(slide(a.cols, b.cols, reach), slide(a.rows, b.rows, reach)) / a.w) * (1000 / ms);
}

// ── all of them ──────────────────────────────────────────────────

export interface FrameInput {
  /** The picture, its longer side about 320 px. */
  small: Rgba;
  /** Square luminance patches from the sheet, at the scale where the picture's longer side is `patchScale` px. */
  patches: Gray[];
  patchScale: number;
  /** Full size of the picture. */
  width: number;
  height: number;
  at: number;
}

export interface Reading {
  at: number;
  width: number;
  height: number;
  page: FoundPage | null;
  /** The paper's grid was seen (an ECG page, not any sheet). */
  grid: GridReading | null;
  pxPerMm: number | null;
  light: LightReading | null;
  checks: Record<CheckName, Check>;
  /** Kept for the next frame's steadiness. */
  glance: Glance;
}

const WHOLE: Quad = [[0, 0], [1, 0], [1, 1], [0, 1]];
const none = (): Check => ({ value: null, score: 0, ok: false });

/**
 * Pixels per mm of the picture, from the grid; null unless the grid repeats clearly and agrees with the sheet's size
 * (a number that may be wrong is not given).
 */
function scaleOf(grid: GridReading | null, sheetPx: number, scale: number): number | null {
  if (!grid?.spacing || grid.regularity < 0.35) return null;
  const v = pxPerMm(grid.spacing, sheetPx), guess = sheetPx / 285;
  return v / guess > 0.75 && v / guess < 1.33 ? v / scale : null;
}

export function readFrame(f: FrameInput, last: { glance: Glance; at: number } | null): Reading {
  const g = luma(f.small), gl = glance(g);
  let page = findPage(f.small);
  const scale = f.patchScale / Math.max(f.width, f.height);
  const sheetPx = (page ? pose(page.quad, f.width, f.height).longSidePx : Math.max(f.width, f.height)) * scale;
  const grids = f.patches.map(readGrid).filter((r) => r.coherence > 0.15 && isEcgGrid(r, sheetPx));
  grids.sort((a, b) => b.regularity - a.regularity);
  const grid = grids[0] ?? null;
  // no outline but plenty of grid: the sheet fills the picture
  const fills = !page && grids.length > 0 && grid.regularity > 0.25;
  if (fills) page = { quad: WHOLE, fit: 0.3, cut: [true, true, true, true] };

  const moved = last ? movement(last.glance, gl, f.at - last.at) : null;
  const steady = check(moved, moved === null ? 0 : ramp(moved, LIMITS.steady));
  const sharpVals = f.patches.map(sharpness).filter((v): v is number => v !== null);
  const sharpV = sharpVals.length ? Math.max(...sharpVals) : null;
  const sharp = check(sharpV, sharpV === null ? 0 : ramp(sharpV, LIMITS.sharp));
  if (!page) {
    const level = quantile(g.data, 0.5);
    return {
      at: f.at, width: f.width, height: f.height, page: null, grid, pxPerMm: null, light: null, glance: gl,
      checks: { page: none(), whole: none(), upright: none(), near: none(), level: none(), steady, light: check(level, ramp(level, { good: 70, bad: 12 })), shadow: none(), glare: none(), sharp },
    };
  }
  const p = pose(page.quad, f.width, f.height);
  const light = readLight(g, page.quad);
  const cuts = page.cut.filter(Boolean).length;
  const turn = !fills && page.fit >= 0.5 ? p.turn : grid ? grid.angle : p.turn;
  const levelScore = Math.min(ramp(Math.abs(turn), LIMITS.turn), ramp(p.skew, LIMITS.skew));
  return {
    at: f.at, width: f.width, height: f.height, page, grid, light, glance: gl,
    pxPerMm: scaleOf(grid, p.longSidePx * scale, scale),
    checks: {
      page: check(page.fit, fills ? 0.6 : Math.min(1, page.fit / 0.6)),
      whole: check(cuts, cuts === 0 ? 1 : cuts === 1 ? 0.4 : 0.2),
      upright: check(p.tall ? 90 : 0, p.tall ? 0.2 : 1),
      near: check(p.near, ramp(p.near, LIMITS.near)),
      level: check(Math.max(Math.abs(turn), p.skew * 60), levelScore),
      steady,
      light: check(light.level, ramp(light.level, LIMITS.light)),
      shadow: check(light.evenness, ramp(light.evenness, LIMITS.shadow)),
      glare: check(light.glare, ramp(light.glare, LIMITS.glare)),
      sharp,
    },
  };
}
