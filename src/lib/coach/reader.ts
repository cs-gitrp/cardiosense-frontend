/** One frame through the classical checks: cutting, two looks (the sheet first, then the print inside it), memory. */
import { findPage, readFrame, type Glance, type Reading } from "./checks";
import { Cutter, type FrameSource, type MakeCanvas } from "./cut";
import type { Quad } from "./image";

export class FrameReader {
  private readonly cutter: Cutter;
  private last: { glance: Glance; at: number } | null = null;
  private sheet: Quad | null = null;

  constructor(make: MakeCanvas) { this.cutter = new Cutter(make); }

  read(src: FrameSource, w: number, h: number, at: number, still = false): Reading {
    const small = this.cutter.small(src, w, h);
    // a live frame cuts the print where the sheet was a moment ago; a photo looks for its sheet first
    const sheet = still ? findPage(small)?.quad ?? null : this.sheet;
    const { patches, scale } = this.cutter.print(src, w, h, sheet);
    const r = readFrame({ small, patches, patchScale: scale, width: w, height: h, at }, still ? null : this.last);
    if (still) return { ...r, checks: { ...r.checks, steady: { value: null, score: 1, ok: true } } };
    this.last = { glance: r.glance, at };
    this.sheet = r.page?.quad ?? null;
    return r;
  }
}
