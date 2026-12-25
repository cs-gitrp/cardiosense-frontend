/** Cuts the small pictures the checks and the model need out of a full camera frame, on any 2D canvas. */
import { PATCH, PAD, SIZE, SMALL_SIDE, letterbox, patchWindows, PRINT_PATCH, printWindows } from "./frames";
import type { Gray, Pt, Rgba } from "./image";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type CanvasLike = HTMLCanvasElement | OffscreenCanvas;
export type MakeCanvas = (w: number, h: number) => CanvasLike;
export type FrameSource = ImageBitmap | HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;

export const offscreen: MakeCanvas = (w, h) => new OffscreenCanvas(w, h);
export const onscreen: MakeCanvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });

/** One reusable canvas: a new one per frame would churn memory on phones. */
export class Cutter {
  private c: CanvasLike | null = null;
  constructor(private readonly make: MakeCanvas) {}

  private ctx(w: number, h: number): Ctx {
    if (!this.c) this.c = this.make(w, h);
    if (this.c.width !== w || this.c.height !== h) { this.c.width = w; this.c.height = h; }
    const x = this.c.getContext("2d", { willReadFrequently: true }) as Ctx | null;
    if (!x) throw new Error("no 2D canvas");
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = "high";
    return x;
  }

  small(src: FrameSource, w: number, h: number): Rgba {
    const k = SMALL_SIDE / Math.max(w, h), sw = Math.max(1, Math.round(w * k)), sh = Math.max(1, Math.round(h * k));
    const x = this.ctx(sw, sh);
    x.drawImage(src, 0, 0, sw, sh);
    return { w: sw, h: sh, data: x.getImageData(0, 0, sw, sh).data };
  }

  private gray(x: Ctx, left: number, w: number, h: number): Gray {
    const d = x.getImageData(left, 0, w, h).data, out = new Float32Array(w * h);
    for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
    return { w, h, data: out };
  }

  /** The two print patches, and the scale they are at (the picture's longer side in patch pixels). */
  print(src: FrameSource, w: number, h: number, sheet: readonly Pt[] | null): { patches: Gray[]; scale: number } {
    const win = printWindows(w, h, sheet), P = PRINT_PATCH;
    const x = this.ctx(P * win.length, P);
    win.forEach((p, i) => x.drawImage(src, p.x, p.y, p.side, p.side, i * P, 0, P, P));
    return { patches: win.map((_, i) => this.gray(x, i * P, P, P)), scale: (P / win[0].side) * Math.max(w, h) };
  }

  /** The model's 320 x 320 frame, [3, 320, 320], 0 to 1. */
  frame(src: FrameSource, w: number, h: number): Float32Array {
    const b = letterbox(w, h), x = this.ctx(SIZE, SIZE);
    x.fillStyle = `rgb(${PAD},${PAD},${PAD})`;
    x.fillRect(0, 0, SIZE, SIZE);
    x.drawImage(src, b.x, b.y, b.dw, b.dh);
    return planes(x.getImageData(0, 0, SIZE, SIZE).data);
  }

  /** The model's detail patches, [1, 192, 288], 0 to 1. */
  detail(src: FrameSource, w: number, h: number): Float32Array {
    const x = this.ctx(3 * PATCH, 2 * PATCH);
    patchWindows(w, h).forEach((p, i) => x.drawImage(src, p.x, p.y, p.side, p.side, (i % 3) * PATCH, Math.floor(i / 3) * PATCH, PATCH, PATCH));
    const g = this.gray(x, 0, 3 * PATCH, 2 * PATCH).data;
    for (let i = 0; i < g.length; i++) g[i] /= 255;
    return g;
  }
}

export function planes(d: ArrayLike<number>): Float32Array {
  const n = d.length / 4, out = new Float32Array(3 * n);
  for (let i = 0, j = 0; i < n; i++, j += 4) { out[i] = d[j] / 255; out[n + i] = d[j + 1] / 255; out[2 * n + i] = d[j + 2] / 255; }
  return out;
}

