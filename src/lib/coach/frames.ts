/**
 * The coach model's two inputs, the same as the training code's (cardiosense_ml/vision/coach/frames.py): the whole
 * picture letterboxed into 320 x 320, and six small patches at the scale where the longer side is 1600 px. A shared
 * fixture (fixtures/frames.json, written by the Python side) keeps the geometry identical.
 */
import type { Pt } from "./image";

export const SIZE = 320;
export const PAD = 114;
export const PATCH = 96;
export const DETAIL_SIDE = 1600;
const PATCH_X = [0.28, 0.5, 0.72], PATCH_Y = [0.4, 0.65];

export interface Letterbox { scale: number; dw: number; dh: number; x: number; y: number }

export function letterbox(w: number, h: number, size = SIZE): Letterbox {
  const scale = size / Math.max(w, h);
  const dw = Math.max(1, Math.floor(w * scale + 0.5)), dh = Math.max(1, Math.floor(h * scale + 0.5));
  return { scale, dw, dh, x: Math.floor((size - dw) / 2), y: Math.floor((size - dh) / 2) };
}

export interface Window { x: number; y: number; side: number }

export function patchWindows(w: number, h: number): Window[] {
  const side = Math.min((PATCH * Math.max(w, h)) / DETAIL_SIDE, w, h);
  const keep = (v: number, hi: number) => Math.min(Math.max(v, 0), hi);
  return PATCH_Y.flatMap((fy) => PATCH_X.map((fx) => ({ x: keep(fx * w - side / 2, w - side), y: keep(fy * h - side / 2, h - side), side })));
}

/** A point in fractions of the 320 square -> fractions of the picture (what the overlay draws with). */
export function fromInput([u, v]: Pt, w: number, h: number): Pt {
  const b = letterbox(w, h);
  return [(u * SIZE - b.x) / b.dw, (v * SIZE - b.y) / b.dh];
}

/** The classical checks' view: the picture at 320 px, and two 192 px patches of print for the grid and the focus. */
export const SMALL_SIDE = 320;
export const PRINT_PATCH = 192;

/** Where to cut the print patches: inside the sheet when it is known (below its header), else around the middle. */
export function printWindows(w: number, h: number, sheet: readonly Pt[] | null): Window[] {
  const side = Math.min((PRINT_PATCH * Math.max(w, h)) / DETAIL_SIDE, w, h);
  const keep = (v: number, hi: number) => Math.min(Math.max(v, 0), hi);
  return [0.36, 0.66].map((fx) => {
    let u = fx, v = 0.55;
    if (sheet) {
      const [a, b, c, d] = sheet, s = 0.58;
      u = (a[0] * (1 - fx) + b[0] * fx) * (1 - s) + (d[0] * (1 - fx) + c[0] * fx) * s;
      v = (a[1] * (1 - fx) + b[1] * fx) * (1 - s) + (d[1] * (1 - fx) + c[1] * fx) * s;
    }
    return { x: keep(u * w - side / 2, w - side), y: keep(v * h - side / 2, h - side), side };
  });
}
