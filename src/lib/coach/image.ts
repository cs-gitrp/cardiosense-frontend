/**
 * The few image operations the camera coach needs, written by hand so the page does not ship OpenCV.js (about 10 MB
 * of WASM for a dozen functions). Plain typed arrays in and out: they run in a worker, in Node and in the tests.
 */

export interface Gray { w: number; h: number; data: Float32Array }
export interface Rgba { w: number; h: number; data: Uint8ClampedArray | Uint8Array }
export type Pt = [number, number];
/** Four corners, clockwise from the top left as they appear in the picture. */
export type Quad = [Pt, Pt, Pt, Pt];

export function luma(im: Rgba): Gray {
  const n = im.w * im.h, out = new Float32Array(n), d = im.data;
  for (let i = 0, j = 0; i < n; i++, j += 4) out[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  return { w: im.w, h: im.h, data: out };
}

/** Half size, each pixel the mean of four. */
export function halve(im: Rgba): Rgba {
  const w = im.w >> 1, h = im.h >> 1, out = new Uint8ClampedArray(w * h * 4).fill(255), d = im.data, row = im.w * 4;
  for (let y = 0; y < h; y++) for (let x = 0, o = y * w * 4, p = 2 * y * row; x < w; x++, o += 4, p += 8) {
    for (let c = 0; c < 3; c++) out[o + c] = (d[p + c] + d[p + 4 + c] + d[p + row + c] + d[p + row + 4 + c]) / 4;
  }
  return { w, h, data: out };
}

/** 3 x 3 box blur, edges repeated; `times` passes approach a Gaussian. */
export function blur3(g: Gray, times = 1): Gray {
  const { w, h } = g, n = w * h, tmp = new Float32Array(n);
  let a = g.data;
  for (let t = 0; t < times; t++) {
    const out = new Float32Array(n);
    for (let y = 0; y < h; y++) {
      const r = y * w, e = r + w - 1;
      tmp[r] = (2 * a[r] + a[r + 1]) / 3;
      tmp[e] = (2 * a[e] + a[e - 1]) / 3;
      for (let i = r + 1; i < e; i++) tmp[i] = (a[i - 1] + a[i] + a[i + 1]) / 3;
    }
    for (let y = 0; y < h; y++) {
      const r = y * w, u = y ? -w : 0, d = y < h - 1 ? w : 0;
      for (let i = r; i < r + w; i++) out[i] = (tmp[i + u] + tmp[i] + tmp[i + d]) / 3;
    }
    a = out;
  }
  return { w, h, data: a === g.data ? a.slice() : a };
}

/** Shrinks by a whole factor, averaging each block (what a camera preview does, and no aliasing). */
export function shrink(g: Gray, k: number): Gray {
  const w = Math.floor(g.w / k), h = Math.floor(g.h / k), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let j = 0; j < k; j++) for (let i = 0, p = (y * k + j) * g.w + x * k; i < k; i++) s += g.data[p + i];
    out[y * w + x] = s / (k * k);
  }
  return { w, h, data: out };
}

/** The p-th quantile (0 to 1) from a 256-bin histogram; values outside 0 to 255 are clipped. */
export function quantile(v: ArrayLike<number>, p: number): number {
  const hist = new Uint32Array(256);
  let n = 0;
  for (let i = 0; i < v.length; i++) { hist[Math.max(0, Math.min(255, v[i] | 0))]++; n++; }
  if (!n) return 0;
  let c = 0;
  for (let b = 0; b < 256; b++) { c += hist[b]; if (c >= p * n) return b; }
  return 255;
}

/** Otsu's threshold on values 0 to 255: the cut that best splits them in two, and how well it does (0 to 1). */
export function otsu(v: Float32Array): { t: number; separation: number } {
  const hist = new Float64Array(256);
  for (let i = 0; i < v.length; i++) hist[Math.max(0, Math.min(255, v[i] | 0))]++;
  const n = v.length;
  let sum = 0, sq = 0;
  for (let b = 0; b < 256; b++) { sum += b * hist[b]; sq += b * b * hist[b]; }
  const total = sq / n - (sum / n) ** 2;
  let wB = 0, sB = 0, best = -1, lo = 127, hi = 127;
  for (let b = 0; b < 255; b++) {
    wB += hist[b];
    if (!wB) continue;
    const wF = n - wB;
    if (!wF) break;
    sB += b * hist[b];
    const d = sB / wB - (sum - sB) / wF, between = (wB / n) * (wF / n) * d * d;
    if (between > best * (1 + 1e-9)) { best = between; lo = hi = b; } else if (Math.abs(between - best) <= best * 1e-9) hi = b;
  }
  return { t: (lo + hi) / 2 + 1, separation: total > 1e-6 ? best / total : 0 };
}

// ── shapes ───────────────────────────────────────────────────────

/** Grow (grow = true) or shrink a mask by one pixel, `times` times, with a 3 x 3 square; the picture's edge repeats. */
export function morph(m: Uint8Array, w: number, h: number, grow: boolean, times: number): Uint8Array {
  let a = m;
  for (let t = 0; t < times; t++) {
    const mid = new Uint8Array(w * h), out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let i = y * w, e = i + w - 1, s = i; i <= e; i++) {
      const l = a[i > s ? i - 1 : i], c = a[i], r = a[i < e ? i + 1 : i];
      mid[i] = grow ? l | c | r : l & c & r;
    }
    for (let y = 0; y < h; y++) {
      const u = y ? -w : 0, d = y < h - 1 ? w : 0;
      for (let i = y * w, e = i + w; i < e; i++) out[i] = grow ? mid[i + u] | mid[i] | mid[i + d] : mid[i + u] & mid[i] & mid[i + d];
    }
    a = out;
  }
  return a;
}

/** The largest 4-connected blob of ones: its pixel count and, per row, its leftmost and rightmost pixel. */
export function largestBlob(m: Uint8Array, w: number, h: number): { area: number; left: Int32Array; right: Int32Array; mask: Uint8Array } | null {
  const label = new Int32Array(w * h), stack = new Int32Array(w * h);
  let best = 0, bestId = 0, id = 0;
  for (let s = 0; s < m.length; s++) {
    if (!m[s] || label[s]) continue;
    id++;
    let top = 0, n = 0;
    stack[top++] = s;
    label[s] = id;
    while (top) {
      const p = stack[--top], x = p % w;
      n++;
      if (x > 0 && m[p - 1] && !label[p - 1]) { label[p - 1] = id; stack[top++] = p - 1; }
      if (x < w - 1 && m[p + 1] && !label[p + 1]) { label[p + 1] = id; stack[top++] = p + 1; }
      if (p >= w && m[p - w] && !label[p - w]) { label[p - w] = id; stack[top++] = p - w; }
      if (p < w * (h - 1) && m[p + w] && !label[p + w]) { label[p + w] = id; stack[top++] = p + w; }
    }
    if (n > best) { best = n; bestId = id; }
  }
  if (!best) return null;
  const left = new Int32Array(h).fill(-1), right = new Int32Array(h).fill(-1), mask = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (label[y * w + x] === bestId) {
    if (left[y] < 0) left[y] = x;
    right[y] = x;
    mask[y * w + x] = 1;
  }
  return { area: best, left, right, mask };
}

/** Convex hull (Andrew's monotone chain), clockwise on a y-down picture. */
export function hull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (src: Pt[]) => {
    const out: Pt[] = [];
    for (const q of src) {
      while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}

export function area(p: Pt[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; }
  return Math.abs(s) / 2;
}

function meet(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const r: Pt = [b[0] - a[0], b[1] - a[1]], s: Pt = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  return [a[0] + r[0] * t, a[1] + r[1] * t];
}

/**
 * The four-sided figure that hugs a convex outline: drop, one at a time, the side whose removal (its neighbours
 * extended until they meet) adds the least area. Rounded or dog-eared corners come out sharp.
 */
export function hugQuad(h: Pt[]): Quad | null {
  let p = [...h];
  if (p.length < 4) return null;
  while (p.length > 4) {
    let best = Infinity, at = -1, pt: Pt | null = null;
    const n = p.length;
    for (let i = 0; i < n; i++) {
      const a = p[(i + n - 1) % n], b = p[i], c = p[(i + 1) % n], d = p[(i + 2) % n];
      const m = meet(a, b, d, c);
      if (!m) continue;
      // the extended sides must meet beyond b and c, outside the figure
      const ahead = (b[0] - a[0]) * (m[0] - b[0]) + (b[1] - a[1]) * (m[1] - b[1]) >= -1e-6 && (c[0] - d[0]) * (m[0] - c[0]) + (c[1] - d[1]) * (m[1] - c[1]) >= -1e-6;
      if (!ahead) continue;
      const add = area([b, m, c]);
      if (add < best) { best = add; at = i; pt = m; }
    }
    if (at < 0 || !pt) return null;
    const j = (at + 1) % p.length;
    p[at] = pt;
    p = p.filter((_, k) => k !== j);
  }
  return orderQuad(p as Quad);
}

/** Clockwise from the corner nearest the picture's top left. */
export function orderQuad(q: Pt[]): Quad {
  const cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
  const s = [...q].sort((a, b) => Math.atan2(a[1] - cy, a[0] - cx) - Math.atan2(b[1] - cy, b[0] - cx));
  let k = 0;
  for (let i = 1; i < 4; i++) if (s[i][0] + s[i][1] < s[k][0] + s[k][1]) k = i;
  return [s[k], s[(k + 1) % 4], s[(k + 2) % 4], s[(k + 3) % 4]] as Quad;
}

// ── perspective ──────────────────────────────────────────────────

export type Homography = [number, number, number, number, number, number, number, number, number];

/** The projective map that takes src's corners to dst's. Null when the corners do not make a proper figure. */
export function homography(src: Quad, dst: Quad): Homography | null {
  const m: number[][] = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = src[i], [u, v] = dst[i];
    m.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-10) return null;
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < 8; r++) if (r !== c) {
      const f = m[r][c] / m[c][c];
      if (f) for (let k = c; k < 9; k++) m[r][k] -= f * m[c][k];
    }
  }
  const h = m.map((r, i) => r[8] / r[i]);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

export function project(h: Homography, [x, y]: Pt): Pt {
  const d = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / d, (h[3] * x + h[4] * y + h[5]) / d];
}

export function insideQuad(q: Pt[], x: number, y: number): boolean {
  let sign = 0;
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length];
    const c = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    if (Math.abs(c) < 1e-9) continue;
    if (sign && Math.sign(c) !== sign) return false;
    sign = Math.sign(c);
  }
  return true;
}
