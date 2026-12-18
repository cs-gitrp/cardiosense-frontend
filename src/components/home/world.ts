/** The home page's world: a small 3D line renderer on a 2D canvas. Everything in it is drawn with the same pen:
 *  the heart as contour lines (sliced at build time from the baked metaball model), the heart's real electrical loop
 *  (the vectorcardiogram, rebuilt from the recording with the app's own Kors matrix), the twelve lead axes, the
 *  objects recordings come from, the 71 findings, and the person in the opening film as a sculpture of rings.
 *  Lines are batched by depth and colour so a frame is a handful of strokes: real-time 3D without WebGL.
 *
 *  World axes: x towards the patient's left (your right when you face them), y up, z towards you (the front of the
 *  chest). Frank vectorcardiogram axes (X left, Y feet, Z back) map to world as (X, -Y, -Z). */
import { KORS, KORS_LEADS } from "@/lib/see/kors";
import type { Beat } from "./beat";

export type V3 = [number, number, number];
export type WorldData = { contours: { k: string; p: number[]; w: number[] }[]; cA: number[]; cV: number[]; leadsFs: number; clean: Record<string, string>; noisy: Record<string, string> };

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const v3 = { sub, add, mul, dot, cross, norm };

/** A pinhole camera with a movable centre of projection, so the heart can sit anywhere on the page. */
export class Camera {
  eye: V3 = [0, 0, 12]; target: V3 = [0, 0, 0]; up: V3 = [0, 1, 0]; fov = 30; w = 1; h = 1; cx = 0.5; cy = 0.5;
  private r: V3 = [1, 0, 0]; private u: V3 = [0, 1, 0]; private f: V3 = [0, 0, -1]; private fl = 1;
  update() {
    this.f = norm(sub(this.target, this.eye)); this.r = norm(cross(this.f, this.up)); this.u = cross(this.r, this.f);
    this.fl = this.h / 2 / Math.tan((this.fov * Math.PI) / 360);
  }
  /** screen x, screen y, depth along the view (bigger is further), and the scale of one world unit there */
  project(p: V3): [number, number, number, number] {
    const d = sub(p, this.eye), z = dot(d, this.f); if (z < 0.05) return [NaN, NaN, z, 0];
    const k = this.fl / z; return [this.cx * this.w + dot(d, this.r) * k, this.cy * this.h - dot(d, this.u) * k, z, k];
  }
  /** unit vector from the target towards the eye: the direction an electrode at your eye would look from */
  viewDir(): V3 { return norm(sub(this.eye, this.target)); }
}

/** The twelve leads as directions in Frank axes (X left, Y feet, Z back): the hexaxial frontal leads, and the
 *  chest leads around the horizontal plane. Textbook angles, an approximation used to explain, not to measure. */
const FRONT: [string, number][] = [["I", 0], ["II", 60], ["III", 120], ["aVF", 90], ["aVL", -30], ["aVR", -150]];
const CHEST: [string, number][] = [["V1", 115], ["V2", 90], ["V3", 75], ["V4", 60], ["V5", 30], ["V6", 0]];
export const LEADS12: { name: string; frank: V3 }[] = [
  ...FRONT.map(([name, a]) => ({ name, frank: [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180), 0] as V3 })),
  ...CHEST.map(([name, a]) => ({ name, frank: [Math.cos((a * Math.PI) / 180), 0, -Math.sin((a * Math.PI) / 180)] as V3 })),
];
export const frankToWorld = (p: V3): V3 => [p[0], -p[1], -p[2]];
export const worldToFrank = (p: V3): V3 => [p[0], -p[1], -p[2]];

/** The recording's 3D loop: Kors on I, II, V1-V6. Returns X,Y,Z per sample (mV), at leadsFs. */
export function vcgFrom(leads: Record<string, string>) {
  const dec = (s: string) => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); const v = new Int16Array(u.buffer), f = new Float32Array(v.length); for (let i = 0; i < v.length; i++) f[i] = v[i] / 1000; return f; };
  const cols = KORS_LEADS.map((l) => dec(leads[l])), n = cols[0].length;
  const x = new Float32Array(n), y = new Float32Array(n), z = new Float32Array(n);
  for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) { const v = cols[k][i]; x[i] += KORS.X[k] * v; y[i] += KORS.Y[k] * v; z[i] += KORS.Z[k] * v; }
  const lead = (name: string) => { const I = cols[0], II = cols[1]; const ix = (KORS_LEADS as readonly string[]).indexOf(name); if (ix >= 0) return cols[ix]; const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = name === "III" ? II[i] - I[i] : name === "aVR" ? -(I[i] + II[i]) / 2 : name === "aVL" ? I[i] - II[i] / 2 : II[i] - I[i] / 2; return o; };
  return { x, y, z, n, lead };
}

export type Pen = { ctx: CanvasRenderingContext2D; ink: string; accent: string; faint: string; dpr: number; flesh: string; vessel: string; artery: string; spark: string; glow: boolean };
type Seg = [number, number, number, number];
/** Draw many segments with few strokes: bucket by alpha level and by accent amount. */
function strokeBins(pen: Pen, bins: Map<string, Seg[]>, width: number) {
  const c = pen.ctx; c.lineCap = "round"; c.lineJoin = "round";
  for (const [key, segs] of Array.from(bins.entries())) {
    const [col, a] = key.split("|"); c.globalAlpha = +a; c.strokeStyle = col === "a" ? pen.accent : col === "m" ? mix(pen.ink, pen.accent, 0.5) : pen.ink; c.lineWidth = width;
    c.beginPath(); for (const [x0, y0, x1, y1] of segs) { c.moveTo(x0, y0); c.lineTo(x1, y1); } c.stroke();
  }
  c.globalAlpha = 1;
}
function mix(a: string, b: string, t: number) { const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",")})`; }
const bin = (bins: Map<string, Seg[]>, key: string, s: Seg) => { let a = bins.get(key); if (!a) bins.set(key, (a = [])); a.push(s); };

/** The heart as contour lines that squeeze with the beat and light up as the electrical wave passes. Each horizontal
 *  slice is also filled with a thin wash of tissue colour, so the slices stack into a body that glows from inside:
 *  coral muscle, pale aorta, blue oxygen-poor vessels, warmer where the wave is passing. */
export type HeartPose = { at: V3; scale: number; alpha: number; map?: (p: V3) => V3; highlight?: string | null; squash?: number; fill?: number };
export class ContourHeart {
  lines: { k: string; p: Float32Array; w: Uint8Array; aw: Float32Array }[];
  cA: V3; cV: V3;
  private buf: Float32Array[] = [];
  constructor(d: WorldData) {
    this.lines = d.contours.map((c) => {
      const w = Uint8Array.from(c.w), n = w.length / 8, aw = new Float32Array(8);
      for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) aw[k] += w[i * 8 + k] / 255 / n;
      return { k: c.k, p: Float32Array.from(c.p, (v) => v / 1000), w, aw };
    });
    this.cA = d.cA as V3; this.cV = d.cV as V3;
    this.buf = this.lines.map((L) => new Float32Array((L.p.length / 3) * 4));
  }
  /** pose: centre and scale in world; detail 0..1 drops lines on slow machines */
  draw(pen: Pen, cam: Camera, b: Beat, pose: HeartPose, detail = 1) {
    if (pose.alpha <= 0.01) return;
    const S = 1.68 * pose.scale, sq = pose.squash ?? 1, sx = S / Math.sqrt(sq), sy = S * sq, act = [b.act.ra, b.act.la, b.act.av, b.act.rv, b.act.lv, b.act.ao, b.act.pa, b.act.svc];
    const centre = cam.project(pose.at), bins = new Map<string, Seg[]>(), c = pen.ctx;
    const HL = { ra: 0, la: 1, av: 2, rv: 3, lv: 4, ao: 5, pa: 6, svc: 7 } as Record<string, number>, hl = pose.highlight ? HL[pose.highlight] : -1;
    const step = detail < 0.7 ? 2 : 1;
    // 1. project every contour point once
    for (let li = 0; li < this.lines.length; li++) {
      const L = this.lines[li], o = this.buf[li];
      for (let i = 0; i < L.p.length / 3; i++) {
        const w = L.w.subarray(i * 8, i * 8 + 8);
        let x = L.p[i * 3], y = L.p[i * 3 + 1], z = L.p[i * 3 + 2];
        const a = (w[0] + w[1]) / 255, v = (w[3] + w[4]) / 255;
        x -= (x - this.cA[0]) * 0.16 * b.atria * a; y -= (y - this.cA[1]) * 0.16 * b.atria * a; z -= (z - this.cA[2]) * 0.16 * b.atria * a;
        x -= (x - this.cV[0]) * 0.13 * b.vent * v; y -= (y - this.cV[1]) * 0.13 * b.vent * v; z -= (z - this.cV[2]) * 0.13 * b.vent * v;
        let p: V3 = [x * sx, (y - 0.03) * sy, z * sx]; if (pose.map) p = pose.map(p); p = add(p, pose.at);
        const q = cam.project(p); let g = 0; for (let k = 0; k < 8; k++) g += (w[k] / 255) * act[k];
        if (hl >= 0) g = Math.max(g, (w[hl] / 255) * 0.9);
        o[i * 4] = q[0]; o[i * 4 + 1] = q[1]; o[i * 4 + 2] = q[2]; o[i * 4 + 3] = g;
      }
    }
    // 2. a soft light behind the heart that swells as the ventricles squeeze
    const fill = (pose.fill ?? 1) * pose.alpha;
    if (fill > 0.01 && !isNaN(centre[0])) {
      const R = S * 1.5 * centre[3], gl = c.createRadialGradient(centre[0], centre[1], 0, centre[0], centre[1], R);
      const k = (pen.glow ? 0.2 : 0.11) * (0.75 + 0.5 * b.vent) * fill;
      gl.addColorStop(0, rgba(pen.flesh, k)); gl.addColorStop(1, rgba(pen.flesh, 0));
      c.save(); if (pen.glow) c.globalCompositeOperation = "lighter"; c.fillStyle = gl; c.fillRect(centre[0] - R, centre[1] - R, R * 2, R * 2); c.restore();
      // 3. the slices, washed with tissue colour
      c.save(); if (pen.glow) c.globalCompositeOperation = "lighter";
      for (let li = 0; li < this.lines.length; li++) {
        const L = this.lines[li]; if (L.k !== "h") continue; const o = this.buf[li], n = L.p.length / 3;
        let gs = 0; for (let i = 0; i < n; i++) gs += o[i * 4 + 3]; gs /= n;
        const blue = L.aw[6] + L.aw[7], pale = L.aw[5], base = blue > 0.45 ? pen.vessel : pale > 0.45 ? pen.artery : pen.flesh;
        c.fillStyle = rgba(mixHex(base, pen.spark, Math.min(1, gs * 1.4)), (pen.glow ? 0.07 : 0.085) * fill * (1 + 1.6 * gs));
        c.beginPath(); let first = true;
        for (let i = 0; i < n; i += step) { const x = o[i * 4], y = o[i * 4 + 1]; if (isNaN(x)) continue; if (first) { c.moveTo(x, y); first = false; } else c.lineTo(x, y); }
        c.closePath(); c.fill();
      }
      c.restore();
    }
    // 4. the contour lines on top, nearer lines darker
    for (let li = 0; li < this.lines.length; li++) {
      const L = this.lines[li], o = this.buf[li]; if (detail < 1 && L.k === "h" && li % 2 === 1) continue;
      for (let i = step; i < L.p.length / 3; i += step) {
        const j = i - step, x0 = o[j * 4], y0 = o[j * 4 + 1], x1 = o[i * 4], y1 = o[i * 4 + 1]; if (isNaN(x0) || isNaN(x1)) continue;
        const g = o[i * 4 + 3], depth = (o[i * 4 + 2] + o[j * 4 + 2]) / 2 - centre[2], front = Math.max(0, Math.min(1, 0.5 - depth / (S * 2.2)));
        const al = (0.12 + 0.88 * front) * pose.alpha * (L.k === "v" ? 0.85 : 1), col = g > 0.42 ? "a" : g > 0.16 ? "m" : "i";
        bin(bins, `${col}|${(Math.round(al * 5) / 5).toFixed(1)}`, [x0, y0, x1, y1]);
      }
    }
    strokeBins(pen, bins, 1.15);
  }
  /** the part nearest a screen point (for touch), from the projected contour points of the last frame */
  pick(sx: number, sy: number, maxDist = 60) {
    const REG = ["ra", "la", "av", "rv", "lv", "ao", "pa", "svc"]; let bd = maxDist, bw: Uint8Array | null = null, bz = Infinity;
    this.lines.forEach((L, li) => { const o = this.buf[li]; for (let i = 0; i < L.p.length / 3; i++) { const d = Math.hypot(o[i * 4] - sx, o[i * 4 + 1] - sy); if (d < bd - 4 || (d < bd + 4 && o[i * 4 + 2] < bz)) { bd = Math.min(bd, d); bz = o[i * 4 + 2]; bw = L.w.subarray(i * 8, i * 8 + 8); } } });
    if (!bw) return null; const w: Uint8Array = bw; let m = 0, k = 0; for (let j = 0; j < 8; j++) if (w[j] > m) { m = w[j]; k = j; } return REG[k];
  }
}
function rgba(hex: string, a: number) { const h = hex.startsWith("rgb") ? hex : hex; if (h.startsWith("rgb")) return h.replace("rgb(", "rgba(").replace(")", `,${a.toFixed(3)})`); const n = parseInt(h.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a.toFixed(3)})`; }
function mixHex(a: string, b: string, t: number) { const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); const A = p(a), B = p(b); return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join(""); }

/** The heart's electrical loop: the vector traced so far this beat, bright; the previous beat, faint; and a needle. */
export function drawLoop(pen: Pen, cam: Camera, vcg: { x: Float32Array; y: Float32Array; z: Float32Array; n: number }, fs: number, from: number, to: number, ghostFrom: number, pose: { at: V3; scale: number; alpha: number }, scribble = false) {
  if (pose.alpha <= 0.01) return;
  const c = pen.ctx, k = 0.62 * pose.scale, T = (vcg.n / fs) * 1000;
  const P = (ms: number): V3 => { const i = Math.floor((((ms % T) + T) % T) / 1000 * fs) % vcg.n; return add(mul(frankToWorld([vcg.x[i], vcg.y[i], vcg.z[i]]), k), pose.at); };
  const path = (a: number, b: number, alpha: number, width: number, col: string) => {
    c.globalAlpha = alpha * pose.alpha; c.strokeStyle = col; c.lineWidth = width; c.beginPath(); let first = true;
    for (let t = a; t <= b; t += 1000 / fs) { const q = cam.project(P(t)); if (isNaN(q[0])) continue; if (first) { c.moveTo(q[0], q[1]); first = false; } else c.lineTo(q[0], q[1]); }
    c.stroke();
  };
  c.lineJoin = "round"; c.lineCap = "round";
  path(ghostFrom, from, scribble ? 0.5 : 0.28, 1.2, pen.accent);
  path(from, to, 0.95, scribble ? 1.2 : 2, pen.accent);
  const o = cam.project(pose.at), tip = cam.project(P(to));
  if (!isNaN(tip[0]) && !scribble) { c.globalAlpha = 0.9 * pose.alpha; c.strokeStyle = pen.ink; c.lineWidth = 1.2; c.beginPath(); c.moveTo(o[0], o[1]); c.lineTo(tip[0], tip[1]); c.stroke(); c.fillStyle = pen.accent; c.beginPath(); c.arc(tip[0], tip[1], 3.6, 0, 7); c.fill(); }
  c.fillStyle = pen.ink; c.globalAlpha = pose.alpha; c.beginPath(); c.arc(o[0], o[1], 2.2, 0, 7); c.fill(); c.globalAlpha = 1;
}

/** The twelve lead axes through the heart, labelled; the one you are nearest lights up. */
export function drawAxes(pen: Pen, cam: Camera, pose: { at: V3; scale: number; alpha: number }, near: string | null, font: string) {
  if (pose.alpha <= 0.01) return [] as { name: string; x: number; y: number }[];
  const c = pen.ctx, R = 2.75 * pose.scale, out: { name: string; x: number; y: number }[] = [];
  for (const L of LEADS12) {
    const d = frankToWorld(L.frank), a = cam.project(add(pose.at, mul(d, -R * 0.3))), b = cam.project(add(pose.at, mul(d, R)));
    if (isNaN(a[0]) || isNaN(b[0])) continue;
    const on = L.name === near; c.globalAlpha = (on ? 0.95 : 0.24) * pose.alpha; c.strokeStyle = on ? pen.accent : pen.ink; c.lineWidth = on ? 1.6 : 1;
    c.setLineDash(on ? [] : [2, 5]); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); c.setLineDash([]);
    c.globalAlpha = (on ? 1 : 0.75) * pose.alpha; c.fillStyle = on ? pen.accent : pen.ink; c.font = font; c.textAlign = "center"; c.textBaseline = "middle";
    const lx = b[0] + (b[0] - a[0]) * 0.06, ly = b[1] + (b[1] - a[1]) * 0.06; c.fillText(L.name, lx, ly); out.push({ name: L.name, x: lx, y: ly });
  }
  c.globalAlpha = 1; return out;
}

/** A person drawn as a sculpture of rings, walking. Units: 40 tall, feet on y = 0, facing +x; +z is their right
 *  (the side the camera watches from, so the watch is on the near, right wrist). */
export type FigurePose = { x: number; phase: number; settle: number; chest: number; raise: number; look: number };
export function figureGeometry(fp: FigurePose) {
  const rings: { pts: V3[]; part: string }[] = [];
  const ring = (c: V3, axis: V3, rx: number, rz: number, part: string, n = 18) => {
    const a = norm(axis), t = Math.abs(a[1]) > 0.9 ? ([1, 0, 0] as V3) : ([0, 1, 0] as V3), u = norm(cross(a, t)), v = cross(a, u), pts: V3[] = [];
    for (let i = 0; i <= n; i++) { const th = (i / n) * Math.PI * 2; pts.push(add(c, add(mul(u, Math.cos(th) * rx), mul(v, Math.sin(th) * rz)))); }
    rings.push({ pts, part });
  };
  const basis = (axis: V3) => { const a = norm(axis), t = Math.abs(a[1]) > 0.9 ? ([1, 0, 0] as V3) : ([0, 1, 0] as V3), u = norm(cross(a, t)); return [u, cross(a, u)] as const; };
  const at = (c: V3, u: V3, v: V3, rx: number, rz: number, th: number): V3 => add(c, add(mul(u, Math.cos(th) * rx), mul(v, Math.sin(th) * rz)));
  // a limb: rings across it, and four lines along it, so it reads as a solid tube from any side
  const bone = (a: V3, b: V3, r0: number, r1: number, n: number, part: string) => {
    const ax = sub(b, a), [u, v] = basis(ax);
    for (let i = 0; i <= n; i++) { const t = i / n; ring(add(a, mul(ax, t)), ax, r0 + (r1 - r0) * t, r0 + (r1 - r0) * t, part, 14); }
    for (let j = 0; j < 4; j++) { const th = (j + 0.5) * (Math.PI / 2), pts: V3[] = []; for (let i = 0; i <= 6; i++) { const t = i / 6, r = r0 + (r1 - r0) * t; pts.push(at(add(a, mul(ax, t)), u, v, r, r, th)); } rings.push({ pts, part }); }
  };
  const ph = fp.phase, bob = Math.abs(Math.sin(ph)) * 0.5 * (1 - fp.settle);
  const hip: V3 = [fp.x, 20.5 + bob, 0], neck: V3 = [fp.x + 0.5 + fp.look * 0.6, 34 + bob, 0];
  // torso: rings wider side to side (z) than front to back (x), broad at the chest, narrow at the waist; and lines down it
  const tor: { c: V3; side: number; fb: number }[] = [];
  for (let i = 0; i <= 13; i++) {
    const t = i / 13, y = hip[1] + (neck[1] - 0.6 - hip[1]) * t, x = hip[0] + (neck[0] - hip[0]) * t;
    const side = Math.max(1.2, 3.1 - 0.5 * Math.sin(t * Math.PI * 0.9) + 0.9 * Math.max(0, t - 0.55) * 1.6 - (t > 0.92 ? (t - 0.92) * 14 : 0)), fb = 1.75 + 0.4 * Math.sin(t * Math.PI);
    ring([x, y, 0], [0, 1, 0], side, fb, "torso", 22); tor.push({ c: [x, y, 0], side, fb });
  }
  { const [u, v] = basis([0, 1, 0]); for (let j = 0; j < 10; j++) { const th = (j / 10) * Math.PI * 2; rings.push({ pts: tor.map((q) => at(q.c, u, v, q.side, q.fb, th)), part: "torso" }); } }
  bone(neck, add(neck, [0.3, 1.4, 0]), 0.95, 0.9, 1, "neck");
  const head: V3 = add(neck, [0.9 + fp.look * 0.8, 3.6 - fp.look * 0.4, 0]);
  for (let i = 1; i < 9; i++) { const t = i / 9, y = -Math.cos(t * Math.PI) * 2.8, r = Math.sin(t * Math.PI) * 2.45; ring(add(head, [0, y, 0]), [0, 1, 0], r * 0.92, r * 1.05, "head", 16); }
  { const [u, v] = basis([0, 1, 0]); for (let j = 0; j < 6; j++) { const th = (j / 6) * Math.PI * 2, pts: V3[] = []; for (let i = 0; i <= 10; i++) { const t = i / 10, y = -Math.cos(t * Math.PI) * 2.8, r = Math.sin(t * Math.PI) * 2.45; pts.push(at(add(head, [0, y, 0]), u, v, r * 0.92, r * 1.05, th)); } rings.push({ pts, part: "head" }); } }
  const leg = (side: number, p: number) => {
    const th = 0.42 * Math.sin(p) * (1 - fp.settle), kn = (Math.max(0, -Math.sin(p + 0.6)) * 0.95 + 0.05) * (1 - fp.settle);
    const h: V3 = add(hip, [0, -0.5, side * 1.6]), k: V3 = add(h, [Math.sin(th) * 9.6, -Math.cos(th) * 9.6, 0]), f: V3 = add(k, [Math.sin(th - kn) * 9.2, -Math.cos(th - kn) * 9.2, 0]);
    bone(h, k, 1.45, 1.05, 5, "leg"); bone(k, f, 1.0, 0.62, 5, "leg"); bone(f, add(f, [2.2, -0.2, 0]), 0.6, 0.45, 1, "foot");
  };
  const arm = (side: number, p: number) => {
    let ua = -0.36 * Math.sin(p) * (1 - fp.settle), fa = ua - 0.3 - 0.2 * Math.max(0, Math.sin(p));
    if (side > 0) { ua = ua + (-0.62 - ua) * fp.raise; fa = fa + (-1.75 - fa) * fp.raise; }      // near (right) arm: the watch, raised to look
    else { ua = ua + (0.42 - ua) * fp.chest; fa = fa + (-2.5 - fa) * fp.chest; }                 // far hand to the chest
    const s: V3 = add(neck, [-0.2, -1.4, side * 3.7]), e: V3 = add(s, [-Math.sin(ua) * 6.4, -Math.cos(ua) * 6.4, side * (fp.raise > 0 && side > 0 ? -0.8 * fp.raise : 0)]);
    const w: V3 = add(e, [-Math.sin(fa) * 6.0, -Math.cos(fa) * 6.0, side > 0 ? -1.2 * fp.raise : -1.6 * fp.chest]);
    bone(s, e, 0.82, 0.62, 4, side > 0 ? "armL" : "armR"); bone(e, w, 0.6, 0.45, 4, side > 0 ? "armL" : "armR");
    return { e, w };
  };
  leg(-1, ph + Math.PI); leg(1, ph);
  const R = arm(-1, ph), L = arm(1, ph + Math.PI);
  // the watch: a small coral frame on the left wrist
  const wd = norm(sub(L.w, L.e)); ring(sub(L.w, mul(wd, 0.6)), wd, 0.75, 0.75, "watch", 12); ring(sub(L.w, mul(wd, 0.2)), wd, 0.75, 0.75, "watch", 12);
  const chest: V3 = [fp.x + 0.55 + fp.look * 0.3, 28.6 + bob, -0.85];   // the heart sits a little to their left (-z)
  return { rings, wrist: L.w, chest, head };
}
export function drawFigure(pen: Pen, cam: Camera, g: ReturnType<typeof figureGeometry>, alpha: number) {
  if (alpha <= 0.01) return; const bins = new Map<string, Seg[]>(), centre = cam.project(g.chest);
  for (const r of g.rings) {
    let prev: [number, number, number, number] | null = null;
    for (const p of r.pts) {
      const q = cam.project(p);
      if (prev && !isNaN(q[0]) && !isNaN(prev[0])) { const depth = (q[2] + prev[2]) / 2 - centre[2], front = Math.max(0, Math.min(1, 0.55 - depth / 9)); const al = (0.18 + 0.82 * front) * alpha; bin(bins, `${r.part === "watch" ? "a" : "i"}|${(Math.round(al * 5) / 5).toFixed(1)}`, [prev[0], prev[1], q[0], q[1]]); }
      prev = q;
    }
  }
  strokeBins(pen, bins, 1.1);
}

/** Recordings come from things: drawn as pen objects (SVG path data) floating around the heart. */
export function drawGlyph(pen: Pen, path: Path2D, x: number, y: number, size: number, alpha: number, accent = false, o: { draw?: number; rot?: number; scan?: number } = {}) {
  const c = pen.ctx, draw = o.draw ?? 1; c.save(); c.translate(x, y); if (o.rot) c.rotate(o.rot); c.translate(-size / 2, -size / 2); c.scale(size / 100, size / 100);
  c.globalAlpha = alpha * Math.min(1, draw * 1.6); c.fillStyle = pen.faint; c.fill(path);
  c.globalAlpha = alpha; c.strokeStyle = accent ? pen.accent : pen.ink; c.lineWidth = (1.5 * 100) / size; c.lineJoin = "round"; c.lineCap = "round";
  if (draw < 1) { c.setLineDash([720, 720]); c.lineDashOffset = 720 * (1 - draw); }              // the pen draws it on
  c.stroke(path); c.setLineDash([]);
  if (o.scan != null && o.scan > 0 && o.scan < 1) { const y0 = 6 + o.scan * 88; c.strokeStyle = pen.accent; c.globalAlpha = alpha * 0.9; c.lineWidth = (2 * 100) / size; c.beginPath(); c.moveTo(8, y0); c.lineTo(92, y0); c.stroke(); c.globalAlpha = alpha * 0.12; c.fillStyle = pen.accent; c.fillRect(8, 6, 84, y0 - 6); }
  c.restore(); c.globalAlpha = 1;
}
