/**
 * Paper geometry. Pure functions only: no DOM, no canvas.
 *
 * Everything is laid out in millimetres of ECG paper. A single scale factor,
 * `pxPerMm` (CSS pixels per paper millimetre), maps paper to screen, so the
 * same layout is correct at every zoom level: 1 mm is always `pxPerMm` CSS px
 * wide AND tall, 1 s is always `speed` mm, 1 mV is always `gain` mm.
 */
import type { EcgLayout, Gain, PaperPoint, PaperSpeed } from "./types";

// ── Paper constants ─────────────────────────────────────────────────────────
export const MINOR_MM = 1;
export const MAJOR_MM = 5;
export const SPEEDS: readonly PaperSpeed[] = [25, 50];
export const GAINS: readonly Gain[] = [5, 10, 20];
export const DEFAULT_SPEED: PaperSpeed = 25;
export const DEFAULT_GAIN: Gain = 10;
/** Calibration pulse: 1 mV for 200 ms. */
export const CAL_MV = 1;
export const CAL_SECONDS = 0.2;
/** 3x4: each column shows 2.5 s; a page is 10 s. */
export const COLUMN_SECONDS = 2.5;
export const PAGE_SECONDS = 10;
export const RIGHT_MARGIN_MM = 5;

// ── Zoom limits (CSS px per paper mm) ───────────────────────────────────────
export const FIT_MIN_PX_PER_MM = 1;
export const FIT_MAX_PX_PER_MM = 8;
export const MIN_PX_PER_MM = 0.75;
export const MAX_PX_PER_MM = 40;

// ── Unit conversions ───────────────────────────────────────────────────────
export const mmToPx = (mm: number, pxPerMm: number) => mm * pxPerMm;
export const pxToMm = (px: number, pxPerMm: number) => px / pxPerMm;
export const secondsToMm = (s: number, speed: PaperSpeed) => s * speed;
export const mmToSeconds = (mm: number, speed: PaperSpeed) => mm / speed;
export const mvToMm = (mv: number, gain: Gain) => mv * gain;
export const mmToMv = (mm: number, gain: Gain) => mm / gain;

const ceilTo = (v: number, step: number) => step * Math.ceil(v / step - 1e-9);

/** Width of the calibration column at the start of each row: the 200 ms pulse plus 2 mm either side, rounded up to a large box. */
export function calibrationColumnMm(speed: PaperSpeed): number {
  return ceilTo(CAL_SECONDS * speed + 4, MAJOR_MM);
}

/** Row height: room for about 4 mV, at least 25 mm, always whole large boxes. */
export function rowHeightMm(gain: Gain, single = false): number {
  return single ? ceilTo(Math.max(40, 6 * gain), MAJOR_MM) : ceilTo(Math.max(25, 4 * gain), MAJOR_MM);
}

/** Baseline sits on a major grid line about 60% down the row (QRS is mostly upright). */
export function baselineOffsetMm(rowHeight: number): number {
  return MAJOR_MM * Math.round((0.6 * rowHeight) / MAJOR_MM);
}

export interface CalPulse {
  /** Rising edge. */
  x0Mm: number;
  /** Falling edge. */
  x1Mm: number;
  /** Top of the pulse (baseline minus 1 mV). */
  topMm: number;
  baselineMm: number;
  /** Extent of the flat baseline drawn either side of the pulse. */
  startMm: number;
  endMm: number;
}

/** The 1 mV / 200 ms pulse, centred in a calibration column that starts at colXmm. */
export function calibrationPulse(colXmm: number, baselineMm: number, speed: PaperSpeed, gain: Gain): CalPulse {
  const colW = calibrationColumnMm(speed);
  const w = secondsToMm(CAL_SECONDS, speed);
  const x0 = colXmm + (colW - w) / 2;
  return {
    x0Mm: x0,
    x1Mm: x0 + w,
    topMm: baselineMm - mvToMm(CAL_MV, gain),
    baselineMm,
    startMm: colXmm + 1,
    endMm: colXmm + colW,
  };
}

// ── Layout ──────────────────────────────────────────────────────────────────
export type PanelKind = "cell" | "rhythm" | "strip";

export interface Panel<S> {
  key: string;
  slot: S;
  kind: PanelKind;
  page: number;
  row: number;
  col: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  /** Absolute y of the 0 mV line. */
  baselineMm: number;
  /** Seconds shown, half-open [t0, t1). */
  t0: number;
  t1: number;
}

export interface Page {
  index: number;
  xMm: number;
  /** Where the trace area starts (after the calibration column). */
  contentXmm: number;
  widthMm: number;
  t0: number;
  t1: number;
}

export interface CalMark {
  colXmm: number;
  baselineMm: number;
}

/** A short vertical tick where the lead changes within a 3x4 row. */
export interface LeadChangeTick {
  xMm: number;
  baselineMm: number;
}

export interface PaperLayout<S> {
  layout: EcgLayout;
  speed: PaperSpeed;
  gain: Gain;
  widthMm: number;
  heightMm: number;
  rowHeightMm: number;
  calWidthMm: number;
  pages: Page[];
  panels: Panel<S>[];
  calMarks: CalMark[];
  ticks: LeadChangeTick[];
}

export type LayoutInput<S> =
  | { layout: "3x4"; duration: number; speed: PaperSpeed; gain: Gain; grid: readonly (readonly S[])[]; rhythm: S | null }
  | { layout: "12x1"; duration: number; speed: PaperSpeed; gain: Gain; strips: readonly S[] }
  | { layout: "single"; duration: number; speed: PaperSpeed; gain: Gain; strip: S };

/** Number of 10 s pages a 3x4 printout of `duration` seconds needs. */
export function pageCount(duration: number): number {
  return Math.max(1, Math.ceil(duration / PAGE_SECONDS - 1e-9));
}

export function buildLayout<S>(input: LayoutInput<S>): PaperLayout<S> {
  const { speed, gain } = input;
  const duration = Math.max(0, input.duration);
  const calW = calibrationColumnMm(speed);
  const single = input.layout === "single";
  const rowH = rowHeightMm(gain, single);
  const base = baselineOffsetMm(rowH);
  const panels: Panel<S>[] = [];
  const calMarks: CalMark[] = [];
  const ticks: LeadChangeTick[] = [];
  const pages: Page[] = [];

  if (input.layout === "3x4") {
    const nPages = pageCount(duration);
    const contentW = secondsToMm(PAGE_SECONDS, speed);
    const colW = secondsToMm(COLUMN_SECONDS, speed);
    const pageW = calW + contentW;
    const rows = input.grid.length + (input.rhythm ? 1 : 0);
    for (let p = 0; p < nPages; p++) {
      const px = p * pageW;
      const t0 = p * PAGE_SECONDS;
      pages.push({ index: p, xMm: px, contentXmm: px + calW, widthMm: pageW, t0, t1: t0 + PAGE_SECONDS });
      input.grid.forEach((cols, r) => {
        const y = r * rowH;
        calMarks.push({ colXmm: px, baselineMm: y + base });
        cols.forEach((slot, c) => {
          const x = px + calW + c * colW;
          panels.push({
            key: `p${p}-r${r}-c${c}`,
            slot,
            kind: "cell",
            page: p,
            row: r,
            col: c,
            xMm: x,
            yMm: y,
            widthMm: colW,
            heightMm: rowH,
            baselineMm: y + base,
            t0: t0 + c * COLUMN_SECONDS,
            t1: t0 + (c + 1) * COLUMN_SECONDS,
          });
          if (c > 0) ticks.push({ xMm: x, baselineMm: y + base });
        });
      });
      if (input.rhythm) {
        const r = input.grid.length;
        const y = r * rowH;
        calMarks.push({ colXmm: px, baselineMm: y + base });
        panels.push({
          key: `p${p}-rhythm`,
          slot: input.rhythm,
          kind: "rhythm",
          page: p,
          row: r,
          col: 0,
          xMm: px + calW,
          yMm: y,
          widthMm: contentW,
          heightMm: rowH,
          baselineMm: y + base,
          t0,
          t1: t0 + PAGE_SECONDS,
        });
      }
    }
    return {
      layout: "3x4",
      speed,
      gain,
      widthMm: nPages * pageW + RIGHT_MARGIN_MM,
      heightMm: rows * rowH,
      rowHeightMm: rowH,
      calWidthMm: calW,
      pages,
      panels,
      calMarks,
      ticks,
    };
  }

  const strips = input.layout === "single" ? [input.strip] : input.strips;
  const contentW = secondsToMm(duration, speed);
  pages.push({ index: 0, xMm: 0, contentXmm: calW, widthMm: calW + contentW, t0: 0, t1: duration });
  strips.forEach((slot, r) => {
    const y = r * rowH;
    calMarks.push({ colXmm: 0, baselineMm: y + base });
    panels.push({
      key: `strip-${r}`,
      slot,
      kind: "strip",
      page: 0,
      row: r,
      col: 0,
      xMm: calW,
      yMm: y,
      widthMm: contentW,
      heightMm: rowH,
      baselineMm: y + base,
      t0: 0,
      t1: duration,
    });
  });
  return {
    layout: input.layout,
    speed,
    gain,
    widthMm: calW + contentW + RIGHT_MARGIN_MM,
    heightMm: Math.max(1, strips.length) * rowH,
    rowHeightMm: rowH,
    calWidthMm: calW,
    pages,
    panels,
    calMarks,
    ticks,
  };
}

/** Paper width (mm) at 25 mm/s that "fit" scales to the viewport width. Speed-independent, so 50 mm/s really looks twice as wide. */
export function referenceWidthMm(layout: EcgLayout, duration: number): number {
  const calW = calibrationColumnMm(25);
  const seconds = layout === "3x4" ? PAGE_SECONDS : Math.min(Math.max(duration, 0), PAGE_SECONDS);
  return calW + secondsToMm(seconds, 25) + RIGHT_MARGIN_MM;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Scale (CSS px per mm) that fits the reference width into `viewWidthPx`. */
export function fitPxPerMm(viewWidthPx: number, refWidthMm: number): number {
  if (!(viewWidthPx > 0) || !(refWidthMm > 0)) return FIT_MIN_PX_PER_MM;
  return clamp(viewWidthPx / refWidthMm, FIT_MIN_PX_PER_MM, FIT_MAX_PX_PER_MM);
}

/** Sample indices [start, end) a panel showing [t0, t1) covers, clamped to the record. */
export function panelSampleRange(t0: number, t1: number, fs: number, n: number): [number, number] {
  const a = clamp(Math.ceil(t0 * fs - 1e-6), 0, n);
  const b = clamp(Math.ceil(t1 * fs - 1e-6), 0, n);
  return [a, Math.max(a, b)];
}

/** Paper x of time t inside a panel. */
export const panelTimeToX = (p: Panel<unknown>, t: number, speed: PaperSpeed) => p.xMm + secondsToMm(t - p.t0, speed);
/** Time at paper x inside a panel. */
export const panelXToTime = (p: Panel<unknown>, xMm: number, speed: PaperSpeed) => p.t0 + mmToSeconds(xMm - p.xMm, speed);
/** Millivolts at paper y inside a panel. */
export const panelYToMv = (p: Panel<unknown>, yMm: number, gain: Gain) => mmToMv(p.baselineMm - yMm, gain);
/** Paper y of a millivolt value inside a panel. */
export const panelMvToY = (p: Panel<unknown>, mv: number, gain: Gain) => p.baselineMm - mvToMm(mv, gain);

/** Panel containing a paper point, or null (calibration column, margins, outside). */
export function panelAt<S>(layout: PaperLayout<S>, pt: PaperPoint): Panel<S> | null {
  for (const p of layout.panels) {
    if (pt.xMm >= p.xMm && pt.xMm < p.xMm + p.widthMm && pt.yMm >= p.yMm && pt.yMm < p.yMm + p.heightMm) return p;
  }
  return null;
}

/** Record time at a paper x, using the page it falls on. Points in a calibration column snap to that page's start. */
export function paperXToTime(layout: PaperLayout<unknown>, xMm: number): number {
  const pages = layout.pages;
  let page = pages[0];
  for (const p of pages) if (xMm >= p.xMm) page = p;
  const t = page.t0 + mmToSeconds(xMm - page.contentXmm, layout.speed);
  return clamp(t, page.t0, page.t1);
}

// ── Viewport ────────────────────────────────────────────────────────────────
export interface Viewport {
  pxPerMm: number;
  /** Paper mm at the viewport's left edge (negative = paper centred in a wider view). */
  panXmm: number;
  /** Paper mm at the viewport's top edge. */
  panYmm: number;
  widthPx: number;
  heightPx: number;
}

export function paperToScreen(pt: PaperPoint, vp: Viewport): { x: number; y: number } {
  return { x: (pt.xMm - vp.panXmm) * vp.pxPerMm, y: (pt.yMm - vp.panYmm) * vp.pxPerMm };
}

export function screenToPaper(x: number, y: number, vp: Viewport): PaperPoint {
  return { xMm: vp.panXmm + x / vp.pxPerMm, yMm: vp.panYmm + y / vp.pxPerMm };
}

/**
 * Keep the paper in view along one axis. If the paper is shorter than the
 * view it is centred (negative pan); otherwise the pan stays within [0, paper - view].
 */
export function clampPan(panMm: number, paperMm: number, viewPx: number, pxPerMm: number): number {
  const viewMm = viewPx / pxPerMm;
  if (paperMm <= viewMm) return (paperMm - viewMm) / 2;
  return clamp(panMm, 0, paperMm - viewMm);
}

export function clampViewport(vp: Viewport, paperWmm: number, paperHmm: number): Viewport {
  const pxPerMm = clamp(vp.pxPerMm, MIN_PX_PER_MM, MAX_PX_PER_MM);
  return {
    ...vp,
    pxPerMm,
    panXmm: clampPan(vp.panXmm, paperWmm, vp.widthPx, pxPerMm),
    panYmm: clampPan(vp.panYmm, paperHmm, vp.heightPx, pxPerMm),
  };
}

/** Zoom to `nextPxPerMm`, keeping the paper point under (focusX, focusY) fixed on screen. */
export function zoomAt(vp: Viewport, nextPxPerMm: number, focusX: number, focusY: number, paperWmm: number, paperHmm: number): Viewport {
  const s = clamp(nextPxPerMm, MIN_PX_PER_MM, MAX_PX_PER_MM);
  const anchor = screenToPaper(focusX, focusY, vp);
  return clampViewport(
    { ...vp, pxPerMm: s, panXmm: anchor.xMm - focusX / s, panYmm: anchor.yMm - focusY / s },
    paperWmm,
    paperHmm,
  );
}

/** Paper x-range [x0, x1) currently on screen. */
export function visibleRangeMm(vp: Viewport): { x0: number; x1: number; y0: number; y1: number } {
  return {
    x0: vp.panXmm,
    x1: vp.panXmm + vp.widthPx / vp.pxPerMm,
    y0: vp.panYmm,
    y1: vp.panYmm + vp.heightPx / vp.pxPerMm,
  };
}

/**
 * Sample indices of a panel that are on screen, padded by one sample each
 * side so lines run to the edge. Returns null when the panel is off screen.
 */
export function visiblePanelSamples(
  p: Panel<unknown>,
  vp: Viewport,
  speed: PaperSpeed,
  fs: number,
  n: number,
): [number, number] | null {
  const v = visibleRangeMm(vp);
  if (p.xMm + p.widthMm <= v.x0 || p.xMm >= v.x1 || p.yMm + 1.5 * p.heightMm <= v.y0 || p.yMm - 0.5 * p.heightMm >= v.y1) {
    return null;
  }
  const [a, b] = panelSampleRange(p.t0, p.t1, fs, n);
  if (a >= b) return null;
  const tA = panelXToTime(p, Math.max(v.x0, p.xMm), speed);
  const tB = panelXToTime(p, Math.min(v.x1, p.xMm + p.widthMm), speed);
  const i0 = clamp(Math.floor(tA * fs) - 1, a, b);
  const i1 = clamp(Math.ceil(tB * fs) + 2, a, b);
  return i1 > i0 ? [i0, i1] : null;
}

/**
 * Paper x where time t starts on a given layout kind and speed (inverse of
 * paperXToTime away from page edges). Used to keep the same moment at the
 * left edge when the paper speed changes.
 */
export function paperXForTime(layout: EcgLayout, t: number, speed: PaperSpeed): number {
  const calW = calibrationColumnMm(speed);
  const time = Math.max(0, t);
  if (layout === "3x4") {
    const page = Math.floor(time / PAGE_SECONDS + 1e-9);
    const pageW = calW + secondsToMm(PAGE_SECONDS, speed);
    return page * pageW + calW + secondsToMm(time - page * PAGE_SECONDS, speed);
  }
  return calW + secondsToMm(time, speed);
}
