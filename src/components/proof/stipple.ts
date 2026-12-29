/** Fills a shape with exactly n dots, evenly: the pure half of the proof wall, so "one dot is one test" can be tested. */
import glyphs from "./glyphs.json";

const G = glyphs as unknown as Record<string, [number, string]>;
/** Cap height of the digits, per 1000 units of type size (Mona Sans, weight 720, width 114). */
export const CAP = 0.729;
const TRACK = -34;

/** A number's outline as SVG paths, laid out from x = 0 with the first line's baseline at y = 0, in thousandths of the type
 *  size. A line break in the text stacks it. `top` and `bottom` are the ink's own limits. */
export function layout(text: string): { width: number; top: number; bottom: number; parts: { x: number; y: number; d: string }[] } {
  const parts: { x: number; y: number; d: string }[] = []; let y = 0, width = 0, bottom = 0;
  text.split("\n").forEach((line, i, all) => {
    let x = 0;
    for (const ch of line) { const g = G[ch]; if (!g) throw new Error(`no outline for "${ch}"`); parts.push({ x, y, d: g[1] }); x += g[0] + TRACK; }
    width = Math.max(width, x - TRACK); bottom = y + (line.includes(",") ? 152 : 14);
    if (i < all.length - 1) y += CAP * 1000 + (line.includes(",") ? 172 : 96);
  });
  return { width, top: -CAP * 1000 - 14, bottom, parts };
}
/** The same number on two lines, broken after its point or comma, for a stage taller than it is wide. */
export const stacked = (text: string): string => (/[.,]/.test(text) ? text.replace(/([.,])/, "$1\n") : text.length > 2 && text.endsWith("%") ? text.replace("%", "\n%") : text);

/** Only the middle of every stroke: what a crowd too small to fill a stroke stands along, in single file. */
export function spine(mask: Uint8Array, w: number, h: number, keep = 0.6): Uint8Array {
  const d = new Float32Array(w * h), out = new Uint8Array(w * h), D = Math.SQRT2; let max = 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) d[y * w + x] = Math.min(at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + D, at(x + 1, y - 1) + D);
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) if (mask[y * w + x]) { const v = Math.min(d[y * w + x], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + D, at(x - 1, y + 1) + D); d[y * w + x] = v; if (v > max) max = v; }
  // where strokes meet the middle is fatter than any stroke: measure against the usual middle, not the largest
  const ridge: number[] = []; for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) { const v = at(x, y); if (v > max * 0.4 && ((v >= at(x - 1, y) && v >= at(x + 1, y)) || (v >= at(x, y - 1) && v >= at(x, y + 1)))) ridge.push(v); }
  ridge.sort((p, q) => p - q); const usual = ridge.length ? ridge[ridge.length >> 1] : max;
  for (let i = 0; i < out.length; i++) if (d[i] >= usual * keep) out[i] = 1;
  return out;
}

/** How far apart neighbours stand, for all but the closest few: what a dot can grow to without touching the next. */
export function spacing(xy: Float32Array): number {
  const n = xy.length / 2, near: number[] = [];
  for (let i = 0; i < n; i++) { let b = Infinity; for (let j = 0; j < n; j++) if (j !== i) { const d = (xy[2 * i] - xy[2 * j]) ** 2 + (xy[2 * i + 1] - xy[2 * j + 1]) ** 2; if (d < b) b = d; } near.push(Math.sqrt(b)); }
  near.sort((p, q) => p - q); return near[Math.floor(n * 0.04)] ?? 0;
}

/** The same number every time: a small seeded generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** The filled pixels of a mask in the order a Hilbert curve meets them: neighbours in the list are neighbours on the page,
 *  so taking every k-th one spreads evenly. Empty quarters are skipped whole. */
function along(mask: Uint8Array, w: number, h: number): Uint32Array {
  const T = 16, tw = Math.ceil(w / T), th = Math.ceil(h / T), full = new Uint8Array(tw * th); let count = 0;
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) if (mask[i]) { count++; full[((y / T) | 0) * tw + ((x / T) | 0)] = 1; }
  const out = new Uint32Array(count); let k = 0;
  let side = T; while (side < Math.max(w, h)) side *= 2;
  // (x, y) is a corner of the square, (ax, ay) and (bx, by) its two edges
  const go = (x: number, y: number, ax: number, ay: number, bx: number, by: number, s: number) => {
    const lx = Math.min(x, x + ax, x + bx, x + ax + bx), ly = Math.min(y, y + ay, y + by, y + ay + by);
    if (lx >= w || ly >= h) return;
    if (s === T && !full[((ly / T) | 0) * tw + ((lx / T) | 0)]) return;
    if (s === 1) { const i = ly * w + lx; if (mask[i]) out[k++] = i; return; }
    const cx = ax / 2, cy = ay / 2, dx = bx / 2, dy = by / 2, q = s / 2;
    go(x, y, dx, dy, cx, cy, q); go(x + cx, y + cy, cx, cy, dx, dy, q); go(x + cx + dx, y + cy + dy, cx, cy, dx, dy, q); go(x + cx + bx, y + cy + by, -dx, -dy, -cx, -cy, q);
  };
  go(0, 0, side, 0, 0, side, side);
  return out;
}

/** Exactly `n` points inside the filled pixels of a mask, evenly spread. Small crowds are settled by letting every dot move
 *  to the middle of the pixels nearest to it, a few times over; a very large one is a grain fine enough without.
 *  It pauses after each round, so a page can do this in its spare moments. */
export function* settling(mask: Uint8Array, w: number, h: number, n: number, seed = 1): Generator<void, Float32Array> {
  const r = rng(seed), out = new Float32Array(Math.max(0, n) * 2), px = along(mask, w, h);
  if (!px.length || n <= 0) return out;
  for (let i = 0; i < n; i++) {
    const p = px[Math.min(px.length - 1, Math.floor(((i + r()) / n) * px.length))];
    out[2 * i] = (p % w) + r(); out[2 * i + 1] = ((p / w) | 0) + r();
  }
  if (n > 20000) return out;
  yield;
  const cell = Math.max(1, Math.sqrt(px.length / n) * 1.2), gw = Math.ceil(w / cell) + 1, gh = Math.ceil(h / cell) + 1;
  const step = Math.max(1, Math.floor(px.length / Math.min(120000, Math.max(9000, n * 24)))), head = new Int32Array(gw * gh), next = new Int32Array(n), sx = new Float64Array(n), sy = new Float64Array(n), c = new Uint32Array(n);
  const rounds = n > 6000 ? 5 : n > 400 ? 14 : 40;
  for (let round = 0; round < rounds; round++) {
    head.fill(-1); sx.fill(0); sy.fill(0); c.fill(0);
    for (let i = 0; i < n; i++) { const g = ((out[2 * i + 1] / cell) | 0) * gw + ((out[2 * i] / cell) | 0); next[i] = head[g]; head[g] = i; }
    for (let q = (round * 7) % step; q < px.length; q += step) {
      const x = (px[q] % w) + 0.5, y = ((px[q] / w) | 0) + 0.5, cx = (x / cell) | 0, cy = (y / cell) | 0;
      let best = -1, bd = Infinity;
      for (let ring = 1; ring < 9 && best < 0; ring += ring) {
        for (let gy = Math.max(0, cy - ring); gy <= Math.min(gh - 1, cy + ring); gy++) for (let gx = Math.max(0, cx - ring); gx <= Math.min(gw - 1, cx + ring); gx++) {
          for (let i = head[gy * gw + gx]; i >= 0; i = next[i]) { const dx = out[2 * i] - x, dy = out[2 * i + 1] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
        }
      }
      if (best >= 0) { sx[best] += x; sy[best] += y; c[best]++; }
    }
    for (let i = 0; i < n; i++) if (c[i]) { out[2 * i] = sx[i] / c[i]; out[2 * i + 1] = sy[i] / c[i]; }
    yield;
  }
  return out;
}

/** The same, in one go. */
export function stipple(mask: Uint8Array, w: number, h: number, n: number, seed = 1): Float32Array {
  const g = settling(mask, w, h, n, seed); for (;;) { const s = g.next(); if (s.done) return s.value; }
}

/** Which of n dots are the wrong ones: `wrong` of them, spread by chance but the same every time. */
export function wrongOnes(n: number, wrong: number, seed = 7): Uint8Array {
  const out = new Uint8Array(n), r = rng(seed);
  let left = Math.min(wrong, n);
  for (let i = 0; i < n; i++) if (r() < left / (n - i)) { out[i] = 1; left--; }
  return out;
}
