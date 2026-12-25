/**
 * Drawn ECG pages with known damage, for the tests and the workbench: a sheet with a 1 mm / 5 mm grid and traces,
 * seen by a camera at a known place, tilt and blur. Not used by the product.
 */
import { blur3, homography, project, type Gray, type Pt, type Quad, type Rgba } from "./image";

export interface SceneOptions {
  w?: number; h?: number;
  /** The sheet's corners in fractions of the picture, the page's own top left first. */
  quad?: Quad;
  desk?: [number, number, number];
  paper?: [number, number, number];
  grid?: [number, number, number];
  /** Off = a blank sheet with a few text lines. */
  ecg?: boolean;
  /** Box-blur passes at full size. */
  blur?: number;
  /** Multiplies everything (0.2 = a dark room). */
  gain?: number;
  /** A washed-out spot: centre and radius in sheet fractions. */
  glare?: { x: number; y: number; r: number };
  /** Darkens the sheet to the right of this fraction by this factor. */
  shadow?: { from: number; keep: number };
  noise?: number;
}

/** A quad of the sheet centred in the picture: `share` of its width, turned by `deg`, the far side narrowed by `skew`. */
export function placed(share: number, deg = 0, skew = 0, w = 1600, h = 1200, aspect = 297 / 210): Quad {
  const W = share * w, H = W / aspect, c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
  const at = (x: number, y: number): Pt => [(w / 2 + x * c - y * s) / w, (h / 2 + x * s + y * c) / h];
  const n = (W / 2) * (1 - skew);
  return [at(-n, -H / 2), at(n, -H / 2), at(W / 2, H / 2), at(-W / 2, H / 2)];
}

const MM_W = 297, MM_H = 210;

/** Darkness (0 to 1) of the print at a point of the sheet, in millimetres. */
function ink(x: number, y: number): { grid: number; trace: number } {
  const line = (v: number, step: number, half: number) => { const d = Math.abs(v - step * Math.round(v / step)); return d < half ? 1 : 0; };
  const grid = Math.max(Math.max(line(x, 5, 0.22), line(y, 5, 0.22)), 0.35 * Math.max(line(x, 1, 0.12), line(y, 1, 0.12)));
  let trace = 0;
  if (x > 20 && x < 275) for (let r = 0; r < 4; r++) {
    const base = 62 + r * 38, t = ((x - 20) / 25) % 0.85;
    const beat = 9 * Math.exp(-(((t - 0.25) / 0.012) ** 2)) - 2 * Math.exp(-(((t - 0.285) / 0.014) ** 2)) + 2.2 * Math.exp(-(((t - 0.5) / 0.05) ** 2)) + 1.1 * Math.exp(-(((t - 0.11) / 0.03) ** 2));
    const steep = Math.abs(t - 0.25) < 0.03 ? 1.1 : 0.28;
    if (Math.abs(y - (base - beat)) < steep) trace = 1;
  }
  return { grid, trace };
}

/** Renders the scene at full size, 2 x 2 samples a pixel. */
export function scene(o: SceneOptions = {}): Rgba {
  const w = o.w ?? 1600, h = o.h ?? 1200;
  const quad = o.quad ?? placed(0.88, 0, 0, w, h);
  const desk = o.desk ?? [112, 84, 60], paper = o.paper ?? [236, 232, 230], gc = o.grid ?? [226, 130, 130];
  const px = quad.map(([x, y]) => [x * w, y * h]) as Quad;
  const H = homography(px, [[0, 0], [MM_W, 0], [MM_W, MM_H], [0, MM_H]])!;
  const planes = [new Float32Array(w * h), new Float32Array(w * h), new Float32Array(w * h)];
  let seed = 7;
  const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let a = 0, b = 0, c = 0;
    for (let k = 0; k < 4; k++) {
      const [u, v] = project(H, [x + 0.25 + 0.5 * (k & 1), y + 0.25 + 0.5 * (k >> 1)]);
      if (u < 0 || v < 0 || u > MM_W || v > MM_H) { const g = 1 + 0.05 * Math.sin(y * 0.11 + Math.sin(x * 0.01) * 3); a += desk[0] * g; b += desk[1] * g; c += desk[2] * g; continue; }
      let p = [paper[0], paper[1], paper[2]];
      if (o.ecg !== false) {
        const q = ink(u, v);
        p = p.map((t, i) => t + (gc[i] - t) * q.grid);
        if (q.trace) p = [25, 25, 30];
      } else if (Math.abs((v % 9) - 4.5) < 0.9 && u > 20 && u < 180 && Math.sin(u * 2.1 + 9 * Math.sin(u * 0.37 + Math.floor(v / 9) * 5.3)) > -0.2) p = [40, 40, 40];
      let m = 1;
      if (o.shadow && u / MM_W > o.shadow.from) m = o.shadow.keep;
      let add = 0;
      if (o.glare) { const d = Math.hypot(u / MM_W - o.glare.x, ((v / MM_H - o.glare.y) * MM_H) / MM_W) / o.glare.r; add = 420 * Math.exp(-0.5 * (d * 1.6) ** 4); }
      a += Math.min(255, p[0] * m + add); b += Math.min(255, p[1] * m + add); c += Math.min(255, p[2] * m + add);
    }
    const i = y * w + x;
    planes[0][i] = a / 4; planes[1][i] = b / 4; planes[2][i] = c / 4;
  }
  const out = new Uint8ClampedArray(w * h * 4).fill(255);
  planes.forEach((p, c) => {
    const g = o.blur ? blur3({ w, h, data: p }, o.blur).data : p;
    for (let i = 0; i < g.length; i++) out[i * 4 + c] = g[i] * (o.gain ?? 1) + (o.noise ? (rand() + rand() + rand() - 1.5) * o.noise * 1.2 : 0);
  });
  return { w, h, data: out };
}

/** What the worker cuts from a full picture, done here without a canvas: the small view and the two patches. */
export function cut(full: Rgba, longSide = 320): Rgba {
  const k = Math.max(full.w, full.h) / longSide, w = Math.round(full.w / k), h = Math.round(full.h / k);
  const out = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.floor(x * k), x1 = Math.max(x0 + 1, Math.min(full.w, Math.floor((x + 1) * k)));
    const y0 = Math.floor(y * k), y1 = Math.max(y0 + 1, Math.min(full.h, Math.floor((y + 1) * k)));
    const s = [0, 0, 0];
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) for (let c = 0; c < 3; c++) s[c] += full.data[(j * full.w + i) * 4 + c];
    for (let c = 0; c < 3; c++) out[(y * w + x) * 4 + c] = s[c] / ((x1 - x0) * (y1 - y0));
  }
  return { w, h, data: out };
}

export function crop(full: Rgba, x: number, y: number, side: number): Gray {
  const s = Math.round(side), x0 = Math.round(x), y0 = Math.round(y), data = new Float32Array(s * s);
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) {
    const p = (Math.min(full.h - 1, y0 + j) * full.w + Math.min(full.w - 1, x0 + i)) * 4;
    data[j * s + i] = 0.299 * full.data[p] + 0.587 * full.data[p + 1] + 0.114 * full.data[p + 2];
  }
  return { w: s, h: s, data };
}
