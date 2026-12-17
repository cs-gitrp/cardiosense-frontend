/**
 * The doctor page's 12-lead, laid out in millimetres at true scale: 25 mm/s and 10 mm/mV, a 1 mV calibration pulse
 * at the start of every row. The SVG uses 1 viewBox unit = 1 mm and is given its size in mm, so the printer draws
 * every millimetre as a millimetre. Standard 3×4 layout (each lead for 2.5 s) plus a 10 s lead II rhythm strip.
 */
import type { Display } from "../cardiosense/types";

export const PAPER = {
  speed: 25,       // mm per second
  gain: 10,        // mm per mV
  calMv: 1,
  calSeconds: 0.2,
  calColMm: 10,    // the column the pulse sits in, two large boxes
  cellSeconds: 2.5,
  columns: 4,
  rowMm: 35,       // seven large boxes; neighbouring traces may touch, as on any paper ECG
  baselineMm: 20,  // from the top of each row
} as const;

export const GRID_LAYOUT: readonly (readonly string[])[] = [
  ["I", "aVR", "V1", "V4"],
  ["II", "aVL", "V2", "V5"],
  ["III", "aVF", "V3", "V6"],
];
export const RHYTHM_LEAD = "II";

export interface TraceCell {
  lead: string;
  /** Left edge of the cell. */
  xMm: number;
  baselineMm: number;
  t0: number;
  t1: number;
  /** SVG path in mm; empty when the lead wasn't recorded. */
  d: string;
  recorded: boolean;
}

export interface TraceLayout {
  widthMm: number;
  heightMm: number;
  cells: TraceCell[];
  /** One calibration pulse per row, as a path. */
  cal: string[];
  /** x positions (mm) where the lead changes within a row. */
  dividers: number[];
  seconds: number;
}

/** mV per stored unit. */
export function unitScale(units: string | undefined): number {
  const u = (units ?? "mV").trim().toLowerCase();
  if (u === "uv" || u === "µv" || u === "μv") return 0.001;
  if (u === "v") return 1000;
  return 1;
}

const f = (v: number) => (Math.round(v * 100) / 100).toString();

/** The trace of one lead between t0 and t1 seconds, starting at x0 mm. Gaps (null/NaN) lift the pen. */
export function leadPath(display: Display, col: number, t0: number, t1: number, x0: number, baseline: number): string {
  if (col < 0) return "";
  const k = unitScale(display.units);
  const n = display.signal.length;
  const i0 = Math.max(0, Math.round(t0 * display.fs));
  const i1 = Math.min(n, Math.round(t1 * display.fs));
  let d = "";
  let pen = false;
  for (let i = i0; i < i1; i++) {
    const v = display.signal[i]?.[col];
    if (v == null || !Number.isFinite(v)) { pen = false; continue; }
    const x = x0 + ((i - i0) / display.fs) * PAPER.speed;
    const y = baseline - v * k * PAPER.gain;
    d += `${pen ? "L" : "M"}${f(x)} ${f(y)}`;
    pen = true;
  }
  return d;
}

/** The 1 mV × 200 ms pulse: flat, up 10 mm, across 5 mm, down, flat. */
export function calPath(baseline: number): string {
  const w = PAPER.calSeconds * PAPER.speed;
  const x0 = (PAPER.calColMm - w) / 2;
  const top = baseline - PAPER.calMv * PAPER.gain;
  return `M1 ${f(baseline)}H${f(x0)}V${f(top)}H${f(x0 + w)}V${f(baseline)}H${PAPER.calColMm}`;
}

export function traceLayout(display: Display): TraceLayout {
  const colOf = (lead: string) => display.leads.findIndex((l) => l.toLowerCase() === lead.toLowerCase());
  const cellMm = PAPER.cellSeconds * PAPER.speed;
  const seconds = display.signal.length / display.fs;
  const hasData = (col: number) => col >= 0 && display.signal.some((row) => row?.[col] != null && Number.isFinite(row[col] as number));
  const cells: TraceCell[] = [];
  GRID_LAYOUT.forEach((row, r) => {
    const baseline = r * PAPER.rowMm + PAPER.baselineMm;
    row.forEach((lead, c) => {
      const col = colOf(lead);
      const t0 = c * PAPER.cellSeconds, t1 = t0 + PAPER.cellSeconds;
      const x = PAPER.calColMm + c * cellMm;
      const recorded = hasData(col);
      cells.push({ lead, xMm: x, baselineMm: baseline, t0, t1, d: recorded ? leadPath(display, col, t0, t1, x, baseline) : "", recorded });
    });
  });
  const rb = 3 * PAPER.rowMm + PAPER.baselineMm;
  const rc = colOf(RHYTHM_LEAD);
  const total = PAPER.columns * PAPER.cellSeconds;
  const rRecorded = hasData(rc);
  cells.push({ lead: RHYTHM_LEAD, xMm: PAPER.calColMm, baselineMm: rb, t0: 0, t1: total, d: rRecorded ? leadPath(display, rc, 0, total, PAPER.calColMm, rb) : "", recorded: rRecorded });
  return {
    widthMm: PAPER.calColMm + PAPER.columns * cellMm,
    heightMm: 4 * PAPER.rowMm,
    cells,
    cal: [0, 1, 2, 3].map((r) => calPath(r * PAPER.rowMm + PAPER.baselineMm)),
    dividers: [1, 2, 3].map((c) => PAPER.calColMm + c * cellMm),
    seconds,
  };
}

/** Extent of a path's coordinates, for checking scale. */
export function pathBounds(d: string): { minX: number; maxX: number; minY: number; maxY: number } {
  const xs: number[] = [], ys: number[] = [];
  let x = 0, y = 0;
  for (const m of Array.from(d.matchAll(/([MLHV])\s*(-?[\d.]+)(?:\s+(-?[\d.]+))?/g))) {
    const [, c, p, q] = m;
    if (c === "M" || c === "L") { x = Number(p); y = Number(q); }
    else if (c === "H") x = Number(p);
    else y = Number(p);
    xs.push(x); ys.push(y);
  }
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}
