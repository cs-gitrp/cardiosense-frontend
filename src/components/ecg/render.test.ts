import { describe, expect, it } from "vitest";
import { prepareEcg, type LeadSlot, type PreparedEcg } from "./data";
import { buildLayout, calibrationPulse, type Viewport } from "./geometry";
import { GRID_3X4, STANDARD_LEADS } from "./leads";
import { drawBase, drawOverlay, readAt, type Scene } from "./render";
import { FALLBACK_COLORS } from "./theme";

/** A 2D context that records what is stroked and written. */
function recordingContext() {
  type Pt = [number, number];
  const strokes: { style: string; segments: Pt[][] }[] = [];
  const texts: { text: string; x: number; y: number }[] = [];
  let path: Pt[][] = [];
  const ctx = {
    strokeStyle: "",
    fillStyle: "",
    lineWidth: 1,
    font: "",
    globalAlpha: 1,
    lineJoin: "",
    lineCap: "",
    textBaseline: "",
    setTransform() {},
    fillRect() {},
    strokeRect() {},
    clearRect() {},
    save() {},
    restore() {},
    clip() {},
    fill() {},
    arc() {},
    rect() {},
    roundRect() {},
    setLineDash() {},
    drawImage() {},
    beginPath() {
      path = [];
    },
    moveTo(x: number, y: number) {
      path.push([[x, y]]);
    },
    lineTo(x: number, y: number) {
      if (!path.length) path.push([]);
      path[path.length - 1].push([x, y]);
    },
    stroke() {
      strokes.push({ style: String(ctx.strokeStyle), segments: path.map((s) => s.slice()) });
    },
    fillText(text: string, x: number, y: number) {
      texts.push({ text, x, y });
    },
    measureText(text: string) {
      return { width: text.length * 6 };
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, strokes, texts };
}

function prepared(missing: string[] = [], seconds = 10): PreparedEcg {
  const n = 500 * seconds;
  const r = prepareEcg({
    fs: 500,
    leads: [...STANDARD_LEADS],
    signal: Array.from({ length: n }, (_, i) => STANDARD_LEADS.map((l) => (missing.includes(l) ? null : 0.5 * Math.sin(i / 20)))),
  });
  if (!r.ok) throw new Error(r.detail);
  return r.ecg;
}

function scene3x4(ecg: PreparedEcg): Scene {
  const grid = GRID_3X4.map((row) => row.map((std) => ({ label: std, lead: ecg.byStandard.get(std) ?? null }) as LeadSlot));
  const layout = buildLayout<LeadSlot>({
    layout: "3x4",
    duration: ecg.duration,
    speed: 25,
    gain: 10,
    grid,
    rhythm: { label: "II", lead: ecg.byStandard.get("II") ?? null },
  });
  return { layout, ecg, attr: null, colors: { ...FALLBACK_COLORS } };
}

const vp: Viewport = { pxPerMm: 4, panXmm: 0, panYmm: 0, widthPx: 265 * 4, heightPx: 160 * 4 };

describe("drawing", () => {
  it("never draws a line in a panel whose lead was not recorded, and labels it instead", () => {
    const ecg = prepared(["V4", "V5", "V6"]);
    const scene = scene3x4(ecg);
    const { ctx, strokes, texts } = recordingContext();
    drawBase(ctx, scene, vp, 1);

    const traceStrokes = strokes.filter((s) => s.style === FALLBACK_COLORS.trace);
    expect(traceStrokes.length).toBeGreaterThan(0);
    // Column 3 (V4, V5, V6) spans x = 10 + 187.5 .. 260 mm, rows 0-2 span y = 0 .. 120 mm.
    const inMissing = (x: number, y: number) => x > (197.5 + 1) * 4 && x < (260 - 1) * 4 && y > 0 && y < 120 * 4;
    const pts = traceStrokes.flatMap((s) => s.segments.flat());
    expect(pts.filter(([x, y]) => inMissing(x, y))).toEqual([]);
    // Other leads did draw there? Column 2 (V1-V3) has points.
    expect(pts.some(([x, y]) => x > 140 * 4 && x < 196 * 4 && y < 120 * 4)).toBe(true);
    expect(texts.filter((t) => t.text === "not recorded")).toHaveLength(3);
    for (const label of ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]) {
      expect(texts.some((t) => t.text === label)).toBe(true);
    }
  });

  it("shortens panel notes on a small screen instead of spilling into the next lead", () => {
    const r = prepareEcg({
      fs: 500,
      leads: [...STANDARD_LEADS],
      signal: Array.from({ length: 5000 }, (_, i) => STANDARD_LEADS.map((l) => (l === "aVL" ? 0 : Math.sin(i / 20)))),
    });
    if (!r.ok) throw new Error(r.detail);
    const scene = scene3x4(r.ecg);
    const small: Viewport = { pxPerMm: 1.25, panXmm: 0, panYmm: 0, widthPx: 332, heightPx: 200 };
    const { ctx, texts } = recordingContext();
    drawBase(ctx, scene, small, 1);
    const note = texts.find((t) => t.text.startsWith("flat"))!;
    expect(note.text).toBe("flat signal");
    const aVLx0 = (10 + 62.5) * 1.25;
    expect(note.x).toBeGreaterThanOrEqual(aVLx0);
    expect(note.x + note.text.length * 6).toBeLessThanOrEqual(aVLx0 + 62.5 * 1.25);
  });

  it("draws one calibration pulse per row, exactly gain mm tall and 200 ms wide", () => {
    const ecg = prepared();
    const scene = scene3x4(ecg);
    const { ctx, strokes } = recordingContext();
    drawBase(ctx, scene, vp, 1);
    const cal = strokes.find((s) => s.style === FALLBACK_COLORS.trace && s.segments.length === 4)!;
    expect(cal).toBeTruthy();
    for (const seg of cal.segments) {
      const ys = seg.map(([, y]) => y);
      const xs = seg.map(([x]) => x);
      expect(Math.max(...ys) - Math.min(...ys)).toBe(40); // 10 mm x 4 px/mm
      expect(xs[3] - xs[1]).toBe(20); // 5 mm x 4 px/mm
    }
    const p = calibrationPulse(0, 25, 25, 10);
    expect(p.baselineMm - p.topMm).toBe(10);
  });

  it("marks the end of a short record instead of drawing past it", () => {
    const ecg = prepared([], 2);
    const { ctx, texts } = recordingContext();
    drawBase(ctx, scene3x4(ecg), vp, 1);
    // Columns 1-3 start after 2 s: 9 cells say so.
    expect(texts.filter((t) => t.text === "end of record")).toHaveLength(9);
  });

  it("reads time and voltage under the pointer", () => {
    const ecg = prepared(["V1"]);
    const scene = scene3x4(ecg);
    const r = readAt(scene, { xMm: 10 + 25, yMm: 60 })!; // row 1 = lead II, 1.0 s
    expect(r.label).toBe("II");
    expect(r.t).toBeCloseTo(1, 9);
    expect(r.mv).toBeCloseTo(0.5 * Math.sin(500 / 20), 5);
    const missing = readAt(scene, { xMm: 10 + 130, yMm: 20 })!; // V1 column
    expect(missing.label).toBe("V1");
    expect(missing.mv).toBeNull();
    expect(readAt(scene, { xMm: 3, yMm: 20 })).toBeNull();
    // The last sliver of a cell still reads its last sample (not "no signal").
    const edge = readAt(scene, { xMm: 10 + 62.5 - 0.01, yMm: 60 })!;
    expect(edge.label).toBe("II");
    expect(edge.mv).toBeCloseTo(0.5 * Math.sin(1249 / 20), 5);
  });

  it("draws the overlay without throwing for hover and calipers", () => {
    const ecg = prepared();
    const { ctx, texts } = recordingContext();
    drawOverlay(ctx, scene3x4(ecg), vp, 2, {
      hover: { xMm: 50, yMm: 30 },
      caliper: { a: { xMm: 20, yMm: 25 }, b: { xMm: 40, yMm: 15 } },
    });
    expect(texts.some((t) => t.text.startsWith("800 ms"))).toBe(true);
    expect(texts.some((t) => t.text.includes("+1.00 mV"))).toBe(true);
  });
});
