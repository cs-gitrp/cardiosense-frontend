/**
 * Canvas drawing. Two layers:
 *  - base: paper, grid, attribution bands, calibration pulses, traces, labels
 *  - overlay: hover crosshair and calipers (cheap to redraw on every move)
 *
 * All drawing is done in device pixels (CSS px x devicePixelRatio) so grid
 * lines can be snapped to whole pixels and stay crisp.
 */
import { bucketMax, decimateMinMax } from "./decimate";
import { emptyPanelText, isDrawable, type LeadSlot, type PreparedEcg } from "./data";
import {
  calibrationPulse,
  clamp,
  MAJOR_MM,
  panelAt,
  panelSampleRange,
  panelTimeToX,
  panelXToTime,
  visiblePanelSamples,
  visibleRangeMm,
  type Panel,
  type PaperLayout,
  type Viewport,
} from "./geometry";
import { measureCaliper, formatBpm, formatMs, formatMv } from "./calipers";
import type { NormalisedAttributions } from "./attribution";
import type { EcgColors } from "./theme";
import type { PaperPoint } from "./types";

export interface Scene {
  layout: PaperLayout<LeadSlot>;
  ecg: PreparedEcg;
  /** null when the overlay is off or absent. */
  attr: NormalisedAttributions | null;
  colors: EcgColors;
}

export interface OverlayState {
  hover: PaperPoint | null;
  caliper: { a: PaperPoint; b: PaperPoint } | null;
  /** The wave a tap fell in (record seconds), outlined on the tapped lead with its name. */
  wave?: { from: number; to: number; label: string; at: PaperPoint } | null;
}

/** Minor grid fades in between these scales (CSS px per mm); below it the 1 mm lines would merge into a wash. */
export const MINOR_GRID_FADE: readonly [number, number] = [1.8, 3.2];

const ATTR_LEVELS = 12;

class Mapper {
  readonly k: number;
  constructor(readonly vp: Viewport, readonly dpr: number) {
    this.k = vp.pxPerMm * dpr;
  }
  x(mm: number) {
    return (mm - this.vp.panXmm) * this.k;
  }
  y(mm: number) {
    return (mm - this.vp.panYmm) * this.k;
  }
}

/** Centre of a w-pixel-wide line nearest v, so 1 px lines land on whole pixels. */
function snap(v: number, w: number): number {
  return w % 2 === 1 ? Math.round(v - 0.5) + 0.5 : Math.round(v);
}

export function traceWidthCss(pxPerMm: number): number {
  return clamp(0.28 * pxPerMm, 1.1, 2.4);
}

function labelFontCss(pxPerMm: number): number {
  return clamp(3.4 * pxPerMm, 10, 17);
}

export function drawBase(ctx: CanvasRenderingContext2D, scene: Scene, vp: Viewport, dpr: number): void {
  const { layout, colors } = scene;
  const m = new Mapper(vp, dpr);
  const W = Math.round(vp.widthPx * dpr);
  const H = Math.round(vp.heightPx * dpr);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = colors.desk;
  ctx.fillRect(0, 0, W, H);

  const px0 = Math.max(0, m.x(0));
  const px1 = Math.min(W, m.x(layout.widthMm));
  const py0 = Math.max(0, m.y(0));
  const py1 = Math.min(H, m.y(layout.heightMm));
  if (px1 <= px0 || py1 <= py0) return;

  ctx.fillStyle = colors.paper;
  ctx.fillRect(px0, py0, px1 - px0, py1 - py0);

  drawGrid(ctx, scene, m, W, H, [px0, px1, py0, py1]);
  if (scene.attr) drawAttribution(ctx, scene, m);
  drawCalibration(ctx, scene, m);
  drawTicks(ctx, scene, m);
  drawTraces(ctx, scene, m);
  drawLabels(ctx, scene, m, W);
  drawTimeMarks(ctx, scene, m, W);

  // Paper edge.
  ctx.strokeStyle = colors.paperEdge;
  ctx.lineWidth = 1;
  ctx.strokeRect(snap(m.x(0), 1), snap(m.y(0), 1), Math.round(layout.widthMm * m.k), Math.round(layout.heightMm * m.k));
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  m: Mapper,
  W: number,
  H: number,
  [px0, px1, py0, py1]: number[],
): void {
  const { layout, colors } = scene;
  const s = m.vp.pxPerMm;
  const v = visibleRangeMm(m.vp);
  const mx0 = Math.max(0, Math.floor(v.x0));
  const mx1 = Math.min(Math.floor(layout.widthMm), Math.ceil(v.x1));
  const my0 = Math.max(0, Math.floor(v.y0));
  const my1 = Math.min(Math.floor(layout.heightMm), Math.ceil(v.y1));

  const minorAlpha = clamp((s - MINOR_GRID_FADE[0]) / (MINOR_GRID_FADE[1] - MINOR_GRID_FADE[0]), 0, 1);
  if (minorAlpha > 0) {
    ctx.globalAlpha = minorAlpha;
    ctx.strokeStyle = colors.gridMinor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let mm = mx0; mm <= mx1; mm++) {
      if (mm % MAJOR_MM === 0) continue;
      const x = snap(m.x(mm), 1);
      if (x < 0 || x > W) continue;
      ctx.moveTo(x, py0);
      ctx.lineTo(x, py1);
    }
    for (let mm = my0; mm <= my1; mm++) {
      if (mm % MAJOR_MM === 0) continue;
      const y = snap(m.y(mm), 1);
      if (y < 0 || y > H) continue;
      ctx.moveTo(px0, y);
      ctx.lineTo(px1, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  const mw = m.dpr >= 1.5 ? Math.round(m.dpr) : 1;
  ctx.strokeStyle = colors.gridMajor;
  ctx.lineWidth = mw;
  ctx.beginPath();
  for (let mm = Math.ceil(mx0 / MAJOR_MM) * MAJOR_MM; mm <= mx1; mm += MAJOR_MM) {
    const x = snap(m.x(mm), mw);
    ctx.moveTo(x, py0);
    ctx.lineTo(x, py1);
  }
  for (let mm = Math.ceil(my0 / MAJOR_MM) * MAJOR_MM; mm <= my1; mm += MAJOR_MM) {
    const y = snap(m.y(mm), mw);
    ctx.moveTo(px0, y);
    ctx.lineTo(px1, y);
  }
  ctx.stroke();
}

function panelClip(ctx: CanvasRenderingContext2D, p: Panel<LeadSlot>, m: Mapper, padRows: number): void {
  const x0 = m.x(p.xMm);
  const x1 = m.x(p.xMm + p.widthMm);
  const y0 = m.y(p.yMm - padRows * p.heightMm);
  const y1 = m.y(p.yMm + (1 + padRows) * p.heightMm);
  ctx.beginPath();
  ctx.rect(Math.floor(x0), y0, Math.ceil(x1) - Math.floor(x0), y1 - y0);
  ctx.clip();
}

function drawAttribution(ctx: CanvasRenderingContext2D, scene: Scene, m: Mapper): void {
  const { layout, ecg, attr, colors } = scene;
  if (!attr || !attr.hasSignal) return;
  const { speed } = layout;
  const dxPerSample = (speed * m.k) / ecg.fs;
  for (const p of layout.panels) {
    const lead = p.slot.lead;
    if (!isDrawable(lead)) continue;
    const vals = attr.byLead.get(lead);
    if (!vals) continue;
    const range = visiblePanelSamples(p, m.vp, speed, ecg.fs, ecg.n);
    if (!range) continue;
    const [i0, i1] = range;
    const spb = Math.max(1, 1 / dxPerSample);
    const buckets = bucketMax(vals, i0, i1, spb);
    const xBase = m.x(p.xMm - p.t0 * speed);
    const yTop = m.y(p.yMm + 0.5);
    const yBot = m.y(p.yMm + p.heightMm - 0.5);
    ctx.save();
    panelClip(ctx, p, m, 0);
    const paths: Path2D[] = Array.from({ length: ATTR_LEVELS }, () => new Path2D());
    const used = new Array<boolean>(ATTR_LEVELS).fill(false);
    for (let k = 0; k < buckets.max.length; k++) {
      const v = buckets.max[k];
      if (v < 0.04) continue;
      const a = buckets.start[k];
      const b = buckets.end[k];
      const xa = xBase + a * dxPerSample;
      const xb = xBase + b * dxPerSample;
      const level = Math.min(ATTR_LEVELS - 1, Math.floor(v * ATTR_LEVELS));
      paths[level].rect(xa, yTop, Math.max(1, xb - xa), yBot - yTop);
      used[level] = true;
    }
    for (let l = 0; l < ATTR_LEVELS; l++) {
      if (!used[l]) continue;
      const alpha = 0.06 + 0.5 * ((l + 0.5) / ATTR_LEVELS);
      ctx.fillStyle = `rgb(${colors.heat} / ${alpha.toFixed(3)})`;
      ctx.fill(paths[l]);
    }
    ctx.restore();
  }
}

function drawCalibration(ctx: CanvasRenderingContext2D, scene: Scene, m: Mapper): void {
  const { layout, colors } = scene;
  const w = Math.max(1, Math.round(traceWidthCss(m.vp.pxPerMm) * m.dpr));
  ctx.strokeStyle = colors.trace;
  ctx.lineWidth = w;
  ctx.lineJoin = "miter";
  ctx.lineCap = "butt";
  ctx.beginPath();
  for (const c of layout.calMarks) {
    const pulse = calibrationPulse(c.colXmm, c.baselineMm, layout.speed, layout.gain);
    const yb = snap(m.y(pulse.baselineMm), w);
    const yt = snap(m.y(pulse.topMm), w);
    const x0 = snap(m.x(pulse.x0Mm), w);
    const x1 = snap(m.x(pulse.x1Mm), w);
    ctx.moveTo(m.x(pulse.startMm), yb);
    ctx.lineTo(x0, yb);
    ctx.lineTo(x0, yt);
    ctx.lineTo(x1, yt);
    ctx.lineTo(x1, yb);
    ctx.lineTo(m.x(pulse.endMm), yb);
  }
  ctx.stroke();
}

function drawTicks(ctx: CanvasRenderingContext2D, scene: Scene, m: Mapper): void {
  const { layout, colors } = scene;
  if (!layout.ticks.length) return;
  const w = Math.max(1, Math.round(traceWidthCss(m.vp.pxPerMm) * m.dpr));
  ctx.strokeStyle = colors.trace;
  ctx.lineWidth = w;
  ctx.lineCap = "butt";
  ctx.beginPath();
  for (const t of layout.ticks) {
    const x = snap(m.x(t.xMm), w);
    ctx.moveTo(x, m.y(t.baselineMm - 2.5));
    ctx.lineTo(x, m.y(t.baselineMm + 2.5));
  }
  ctx.stroke();
}

function drawTraces(ctx: CanvasRenderingContext2D, scene: Scene, m: Mapper): void {
  const { layout, ecg, colors } = scene;
  const { speed, gain } = layout;
  const lw = traceWidthCss(m.vp.pxPerMm) * m.dpr;
  const dx = (speed * m.k) / ecg.fs;
  const samplesPerPx = 1 / dx;
  for (const p of layout.panels) {
    const lead = p.slot.lead;
    if (!isDrawable(lead)) continue;
    const range = visiblePanelSamples(p, m.vp, speed, ecg.fs, ecg.n);
    if (!range) continue;
    const [i0, i1] = range;
    const vals = lead.values;
    const xBase = m.x(p.xMm - p.t0 * speed);
    const yb = m.y(p.baselineMm);
    const ky = gain * m.k;
    ctx.save();
    panelClip(ctx, p, m, 0.5);
    ctx.beginPath();
    let down = false;
    if (samplesPerPx <= 1.5) {
      for (let i = i0; i < i1; i++) {
        const v = vals[i];
        if (Number.isNaN(v)) {
          down = false;
          continue;
        }
        const x = xBase + i * dx;
        const y = yb - v * ky;
        if (down) ctx.lineTo(x, y);
        else {
          ctx.moveTo(x, y);
          down = true;
        }
      }
    } else {
      const b = decimateMinMax(vals, i0, i1, samplesPerPx);
      for (let k = 0; k < b.count; k++) {
        if (!b.valid[k]) {
          down = false;
          continue;
        }
        // Two vertices per pixel column: its min and max, entered from the side
        // nearer the previous column so the line does not double back.
        const x = xBase + b.centre[k] * dx;
        const yLo = yb - b.min[k] * ky;
        const yHi = yb - b.max[k] * ky;
        const minFirst = b.first[k] - b.min[k] <= b.max[k] - b.first[k];
        const ya = minFirst ? yLo : yHi;
        const yz = minFirst ? yHi : yLo;
        if (down) ctx.lineTo(x, ya);
        else {
          ctx.moveTo(x, ya);
          down = true;
        }
        if (yz !== ya) ctx.lineTo(x, yz);
      }
    }
    ctx.strokeStyle = colors.trace;
    ctx.lineWidth = lw;
    // Round joins only matter when individual samples are visible; bevel is much cheaper for dense columns.
    ctx.lineJoin = samplesPerPx <= 1.5 ? "round" : "bevel";
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();
  }
}

function drawLabels(ctx: CanvasRenderingContext2D, scene: Scene, m: Mapper, W: number): void {
  const { layout, ecg, colors } = scene;
  const fontCss = labelFontCss(m.vp.pxPerMm);
  const fs = fontCss * m.dpr;
  const pad = 3 * m.dpr;
  const v = visibleRangeMm(m.vp);
  ctx.textBaseline = "top";
  for (const p of layout.panels) {
    if (p.xMm + p.widthMm < v.x0 || p.xMm > v.x1 || p.yMm + p.heightMm < v.y0 || p.yMm > v.y1) continue;
    const px0 = m.x(p.xMm);
    const px1 = m.x(p.xMm + p.widthMm);
    const py0 = m.y(p.yMm);

    // Lead label, kept in view while a long strip is panned.
    ctx.font = `600 ${fs}px ${colors.font}`;
    const label = p.slot.label;
    const tw = ctx.measureText(label).width;
    let lx = px0 + 1.5 * m.k;
    if (p.kind !== "cell") {
      const hi = px1 - tw - pad * 2;
      if (hi > lx) lx = clamp(Math.max(lx, pad * 2), lx, hi);
    }
    const ly = py0 + 1.2 * m.k;
    ctx.fillStyle = colors.labelBacking;
    roundRect(ctx, lx - pad, ly - pad * 0.6, tw + pad * 2, fs + pad * 1.2, 3 * m.dpr);
    ctx.fill();
    ctx.fillStyle = colors.label;
    ctx.fillText(label, lx, ly);

    // Panels without a trace say why, never a flat line.
    let note = "";
    if (!isDrawable(p.slot.lead)) note = emptyPanelText(p.slot);
    else if (p.t0 >= ecg.duration - 1e-9) note = "end of record";
    if (!note) continue;
    const visL = Math.max(px0, 0);
    const visR = Math.min(px1, W);
    if (visR - visL < 20) continue;
    ctx.font = `italic 500 ${fs * 0.86}px ${colors.font}`;
    // Use the longest wording that fits the visible part of the panel; never spill into a neighbour.
    const room = visR - visL - pad * 4;
    const text = [note, ...(SHORTER_NOTES[note] ?? [])].find((t) => ctx.measureText(t).width <= room);
    if (!text) continue;
    note = text;
    const nw = ctx.measureText(note).width;
    const cx = clamp((visL + visR) / 2, visL + nw / 2 + pad * 2, visR - nw / 2 - pad * 2);
    const cy = m.y(p.baselineMm) - fs * 0.45;
    ctx.fillStyle = colors.labelBacking;
    roundRect(ctx, cx - nw / 2 - pad, cy - pad * 0.6, nw + pad * 2, fs * 0.86 + pad * 1.2, 3 * m.dpr);
    ctx.fill();
    ctx.fillStyle = colors.muted;
    ctx.fillText(note, cx - nw / 2, cy);
  }
}

/** Shorter wordings for narrow panels (small screens, zoomed out). */
const SHORTER_NOTES: Record<string, string[]> = {
  "flat signal \u00b7 likely not recorded": ["flat signal", "flat"],
  "not recorded": ["none"],
  "end of record": ["end"],
};

/** Seconds along the top edge of strip layouts; page spans on multi-page 3x4. */
function drawTimeMarks(ctx: CanvasRenderingContext2D, scene: Scene, m: Mapper, W: number): void {
  const { layout, colors } = scene;
  const fs = 10 * m.dpr;
  ctx.font = `500 ${fs}px ${colors.font}`;
  ctx.textBaseline = "top";
  ctx.fillStyle = colors.muted;
  const v = visibleRangeMm(m.vp);
  if (layout.layout === "3x4") {
    if (layout.pages.length < 2) return;
    for (const pg of layout.pages) {
      if (pg.xMm + pg.widthMm < v.x0 || pg.xMm > v.x1) continue;
      const text = `${pg.t0}–${pg.t1} s`;
      const tw = ctx.measureText(text).width;
      const x = m.x(pg.xMm + pg.widthMm) - tw - 6 * m.dpr;
      ctx.fillStyle = colors.labelBacking;
      roundRect(ctx, x - 3 * m.dpr, m.y(0) + 3 * m.dpr, tw + 6 * m.dpr, fs + 4 * m.dpr, 3 * m.dpr);
      ctx.fill();
      ctx.fillStyle = colors.muted;
      ctx.fillText(text, x, m.y(0) + 5 * m.dpr);
    }
    return;
  }
  const page = layout.pages[0];
  const pxPerSecond = layout.speed * m.vp.pxPerMm;
  const step = [1, 2, 5, 10, 30, 60, 120, 300].find((st) => st * pxPerSecond >= 72) ?? 600;
  const tStart = Math.max(step, Math.ceil(((v.x0 - page.contentXmm) / layout.speed) / step) * step);
  for (let t = tStart; t < page.t1; t += step) {
    const x = m.x(page.contentXmm + t * layout.speed);
    if (x > W) break;
    ctx.fillText(t >= 60 && t % 60 === 0 ? `${t / 60} min` : `${t} s`, x + 3 * m.dpr, m.y(0) + 3 * m.dpr);
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

export interface HoverReading {
  label: string;
  t: number;
  /** Signal value at the nearest sample, or null if the lead has no sample there. */
  mv: number | null;
  /** Where the sample sits on the paper (for the dot). */
  dot: PaperPoint | null;
  panel: Panel<LeadSlot>;
}

/** What the crosshair reads at a paper point: the lead, its time and its value at the nearest sample. */
export function readAt(scene: Pick<Scene, "layout" | "ecg">, pt: PaperPoint): HoverReading | null {
  const { layout, ecg } = scene;
  const panel = panelAt(layout, pt);
  if (!panel) return null;
  const t = panelXToTime(panel, pt.xMm, layout.speed);
  const lead = panel.slot.lead;
  let mv: number | null = null;
  let dot: PaperPoint | null = null;
  if (isDrawable(lead)) {
    const [a, b] = panelSampleRange(panel.t0, panel.t1, ecg.fs, ecg.n);
    // Nearest sample that belongs to this panel (edges of a cell included).
    const i = clamp(Math.round(t * ecg.fs), a, b - 1);
    if (b > a) {
      const v = lead.values[i];
      if (!Number.isNaN(v)) {
        mv = v;
        dot = { xMm: panel.xMm + (i / ecg.fs - panel.t0) * layout.speed, yMm: panel.baselineMm - v * layout.gain };
      }
    }
  }
  return { label: panel.slot.label, t, mv, dot, panel };
}

export function drawOverlay(ctx: CanvasRenderingContext2D, scene: Scene, vp: Viewport, dpr: number, state: OverlayState): void {
  const { layout, colors } = scene;
  const m = new Mapper(vp, dpr);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, Math.round(vp.widthPx * dpr), Math.round(vp.heightPx * dpr));
  const top = m.y(0);
  const bottom = m.y(layout.heightMm);

  if (state.wave) {
    const panel = panelAt(layout, state.wave.at);
    const from = panel ? Math.max(panel.t0, state.wave.from) : 0, to = panel ? Math.min(panel.t1, state.wave.to) : 0;
    if (panel && to > from) {
      const x0 = m.x(panelTimeToX(panel, from, layout.speed)), x1 = m.x(panelTimeToX(panel, to, layout.speed));
      const y0 = m.y(panel.yMm), y1 = m.y(panel.yMm + panel.heightMm);
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = colors.caliper;
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = colors.caliper;
      ctx.lineWidth = Math.max(1, dpr);
      ctx.setLineDash([3 * dpr, 3 * dpr]);
      ctx.beginPath();
      ctx.moveTo(snap(x0, 1), y0); ctx.lineTo(snap(x0, 1), y1);
      ctx.moveTo(snap(x1, 1), y0); ctx.lineTo(snap(x1, 1), y1);
      ctx.stroke();
      ctx.restore();
      const fs = 11 * dpr, pad = 4 * dpr;
      ctx.font = `600 ${fs}px ${colors.font}`;
      const tw = ctx.measureText(state.wave.label).width;
      const lx = clamp((x0 + x1) / 2 - tw / 2 - pad, 2, vp.widthPx * dpr - tw - pad * 2 - 2);
      ctx.fillStyle = colors.caliper;
      roundRect(ctx, lx, y0 + 2 * dpr, tw + pad * 2, fs + pad * 2, 4 * dpr);
      ctx.fill();
      ctx.fillStyle = colors.caliperText;
      ctx.textBaseline = "top";
      ctx.fillText(state.wave.label, lx + pad, y0 + 2 * dpr + pad);
    }
  }

  if (state.hover) {
    const r = readAt(scene, state.hover);
    if (r) {
      const x = snap(m.x(state.hover.xMm), 1);
      const y = snap(m.y(state.hover.yMm), 1);
      ctx.strokeStyle = colors.crosshair;
      ctx.lineWidth = 1;
      ctx.setLineDash([4 * dpr, 3 * dpr]);
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x, bottom);
      ctx.moveTo(m.x(r.panel.xMm), y);
      ctx.lineTo(m.x(r.panel.xMm + r.panel.widthMm), y);
      ctx.stroke();
      ctx.setLineDash([]);
      if (r.dot) {
        ctx.beginPath();
        ctx.arc(m.x(r.dot.xMm), m.y(r.dot.yMm), 3.5 * dpr, 0, Math.PI * 2);
        ctx.fillStyle = colors.caliper;
        ctx.fill();
        ctx.lineWidth = 1.5 * dpr;
        ctx.strokeStyle = colors.paper;
        ctx.stroke();
      }
    }
  }

  if (state.caliper) {
    const { a, b } = state.caliper;
    const xa = m.x(a.xMm);
    const xb = m.x(b.xMm);
    const ya = m.y(a.yMm);
    const yb = m.y(b.yMm);
    const yTop = Math.max(top, Math.min(ya, yb) - 6 * m.k);
    const yBot = Math.min(bottom, Math.max(ya, yb) + 6 * m.k);
    const w = Math.max(1, Math.round(1.25 * dpr));
    ctx.strokeStyle = colors.caliper;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(snap(xa, w), yTop);
    ctx.lineTo(snap(xa, w), yBot);
    ctx.moveTo(snap(xb, w), yTop);
    ctx.lineTo(snap(xb, w), yBot);
    ctx.stroke();
    ctx.setLineDash([3 * dpr, 3 * dpr]);
    ctx.beginPath();
    ctx.moveTo(xa, snap(ya, 1));
    ctx.lineTo(xb, snap(ya, 1));
    ctx.moveTo(xa, snap(yb, 1));
    ctx.lineTo(xb, snap(yb, 1));
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [x, y] of [
      [xa, ya],
      [xb, yb],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 3 * dpr, 0, Math.PI * 2);
      ctx.fillStyle = colors.caliper;
      ctx.fill();
    }
    if (Math.abs(xb - xa) >= 2 || Math.abs(yb - ya) >= 2) {
      const meas = measureCaliper(layout, a, b);
      const text = `${formatMs(meas.dtMs)} · ${formatBpm(meas.bpm)} · Δ ${formatMv(meas.dMv, true)}`;
      const fs = 11 * dpr;
      ctx.font = `600 ${fs}px ${colors.font}`;
      const tw = ctx.measureText(text).width;
      const pad = 5 * dpr;
      const W = vp.widthPx * dpr;
      const cx = clamp((xa + xb) / 2, tw / 2 + pad + 2, W - tw / 2 - pad - 2);
      let ty = yTop - fs - pad * 2 - 4 * dpr;
      if (ty < 2) ty = yBot + 4 * dpr;
      ctx.fillStyle = colors.caliper;
      roundRect(ctx, cx - tw / 2 - pad, ty, tw + pad * 2, fs + pad * 2, 5 * dpr);
      ctx.fill();
      ctx.fillStyle = colors.caliperText;
      ctx.textBaseline = "top";
      ctx.fillText(text, cx - tw / 2, ty + pad);
    }
  }
}
