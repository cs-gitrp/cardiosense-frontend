import { describe, expect, it } from "vitest";
import {
  baselineOffsetMm,
  buildLayout,
  CAL_SECONDS,
  calibrationColumnMm,
  calibrationPulse,
  clampPan,
  clampViewport,
  fitPxPerMm,
  GAINS,
  MAJOR_MM,
  MAX_PX_PER_MM,
  MIN_PX_PER_MM,
  mmToMv,
  mmToPx,
  mmToSeconds,
  mvToMm,
  pageCount,
  panelAt,
  panelMvToY,
  panelSampleRange,
  panelTimeToX,
  panelXToTime,
  panelYToMv,
  paperToScreen,
  paperXForTime,
  paperXToTime,
  pxToMm,
  referenceWidthMm,
  rowHeightMm,
  screenToPaper,
  secondsToMm,
  SPEEDS,
  visiblePanelSamples,
  zoomAt,
  type Viewport,
} from "./geometry";
import { GRID_3X4 } from "./leads";
import type { Gain, PaperSpeed } from "./types";

type Slot = { label: string };
const grid = GRID_3X4.map((row) => row.map((label) => ({ label })));
const rhythm = { label: "II" };
const strips = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"].map((label) => ({ label }));

const layout3x4 = (duration: number, speed: PaperSpeed = 25, gain: Gain = 10) =>
  buildLayout<Slot>({ layout: "3x4", duration, speed, gain, grid, rhythm });

const vp = (over: Partial<Viewport> = {}): Viewport => ({ pxPerMm: 4, panXmm: 0, panYmm: 0, widthPx: 800, heightPx: 600, ...over });

describe("unit conversions", () => {
  it("maps millimetres to CSS px through one scale factor and back", () => {
    for (const s of [0.75, 1, 3.7795, 4.49, 8, 40]) {
      expect(mmToPx(1, s)).toBeCloseTo(s, 12);
      expect(mmToPx(5, s)).toBeCloseTo(5 * s, 12);
      expect(pxToMm(mmToPx(37.5, s), s)).toBeCloseTo(37.5, 12);
    }
  });

  it("1 s spans the paper speed in mm, at both speeds", () => {
    expect(secondsToMm(1, 25)).toBe(25);
    expect(secondsToMm(1, 50)).toBe(50);
    expect(secondsToMm(0.2, 25)).toBeCloseTo(5, 12);
    expect(secondsToMm(0.04, 25)).toBeCloseTo(1, 12); // one small box = 40 ms
    expect(secondsToMm(0.2, 50)).toBeCloseTo(10, 12);
    for (const sp of SPEEDS) expect(mmToSeconds(secondsToMm(3.217, sp), sp)).toBeCloseTo(3.217, 12);
  });

  it("1 mV spans the gain in mm, at every gain", () => {
    expect(mvToMm(1, 5)).toBe(5);
    expect(mvToMm(1, 10)).toBe(10);
    expect(mvToMm(1, 20)).toBe(20);
    expect(mvToMm(-0.5, 10)).toBe(-5);
    for (const g of GAINS) expect(mmToMv(mvToMm(1.37, g), g)).toBeCloseTo(1.37, 12);
  });
});

describe("calibration pulse", () => {
  it("is 1 mV tall (gain mm) and 200 ms wide (0.2 x speed mm) for every gain and speed", () => {
    for (const speed of SPEEDS) {
      for (const gain of GAINS) {
        const p = calibrationPulse(0, 25, speed, gain);
        expect(p.baselineMm - p.topMm).toBeCloseTo(gain, 12);
        expect(p.x1Mm - p.x0Mm).toBeCloseTo(CAL_SECONDS * speed, 12);
        // On screen at any zoom the ratio holds: height px = gain * pxPerMm.
        for (const s of [1, 4.49, 12]) expect(mmToPx(p.baselineMm - p.topMm, s)).toBeCloseTo(gain * s, 9);
        // It sits inside its column with flat baseline either side.
        expect(p.x0Mm).toBeGreaterThan(p.startMm);
        expect(p.x1Mm).toBeLessThan(p.endMm);
        expect(p.endMm).toBe(calibrationColumnMm(speed));
      }
    }
  });

  it("columns are whole large boxes", () => {
    expect(calibrationColumnMm(25)).toBe(10);
    expect(calibrationColumnMm(50)).toBe(15);
  });
});

describe("rows", () => {
  it("are whole large boxes with the baseline on a major line", () => {
    expect(GAINS.map((g) => rowHeightMm(g))).toEqual([25, 40, 80]);
    expect(GAINS.map((g) => rowHeightMm(g, true))).toEqual([40, 60, 120]);
    for (const g of GAINS) {
      for (const single of [false, true]) {
        const h = rowHeightMm(g, single);
        expect(h % MAJOR_MM).toBe(0);
        const b = baselineOffsetMm(h);
        expect(b % MAJOR_MM).toBe(0);
        expect(b).toBeGreaterThan(0);
        expect(b).toBeLessThan(h);
      }
    }
  });
});

describe("3x4 layout", () => {
  it("has 12 cells of 2.5 s plus a 10 s rhythm strip on a 10 s page", () => {
    const L = layout3x4(10);
    expect(L.pages).toHaveLength(1);
    expect(L.panels).toHaveLength(13);
    expect(L.widthMm).toBe(10 + 250 + 5);
    expect(L.heightMm).toBe(4 * 40);
    const cells = L.panels.filter((p) => p.kind === "cell");
    expect(cells).toHaveLength(12);
    for (const c of cells) {
      expect(c.widthMm).toBe(62.5);
      expect(c.t1 - c.t0).toBe(2.5);
      expect(c.t0).toBe(2.5 * c.col);
      expect(c.slot.label).toBe(GRID_3X4[c.row][c.col]);
      expect(c.xMm).toBe(10 + 62.5 * c.col);
    }
    const r = L.panels.find((p) => p.kind === "rhythm")!;
    expect(r.slot.label).toBe("II");
    expect([r.t0, r.t1, r.widthMm, r.row]).toEqual([0, 10, 250, 3]);
    expect(L.calMarks).toHaveLength(4);
    expect(L.ticks).toHaveLength(9);
  });

  it("places each standard lead in its clinical cell", () => {
    const L = layout3x4(10);
    const where = (label: string) => {
      const p = L.panels.find((q) => q.kind === "cell" && q.slot.label === label)!;
      return [p.row, p.col, p.t0];
    };
    expect(where("I")).toEqual([0, 0, 0]);
    expect(where("II")).toEqual([1, 0, 0]);
    expect(where("III")).toEqual([2, 0, 0]);
    expect(where("aVR")).toEqual([0, 1, 2.5]);
    expect(where("aVL")).toEqual([1, 1, 2.5]);
    expect(where("aVF")).toEqual([2, 1, 2.5]);
    expect(where("V1")).toEqual([0, 2, 5]);
    expect(where("V3")).toEqual([2, 2, 5]);
    expect(where("V4")).toEqual([0, 3, 7.5]);
    expect(where("V6")).toEqual([2, 3, 7.5]);
  });

  it("doubles in width at 50 mm/s and keeps 2.5 s columns", () => {
    const L = layout3x4(10, 50);
    expect(L.widthMm).toBe(15 + 500 + 5);
    expect(L.panels.filter((p) => p.kind === "cell").every((c) => c.widthMm === 125)).toBe(true);
  });

  it("adds a page per 10 s for long records", () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(2)).toBe(1);
    expect(pageCount(10)).toBe(1);
    expect(pageCount(10.002)).toBe(2);
    expect(pageCount(600)).toBe(60);
    const L = layout3x4(25);
    expect(L.pages.map((p) => [p.xMm, p.t0, p.t1])).toEqual([
      [0, 0, 10],
      [260, 10, 20],
      [520, 20, 30],
    ]);
    expect(L.widthMm).toBe(3 * 260 + 5);
    expect(L.panels).toHaveLength(39);
    const p2v1 = L.panels.find((p) => p.page === 2 && p.slot.label === "V1")!;
    expect([p2v1.t0, p2v1.t1, p2v1.xMm]).toEqual([25, 27.5, 520 + 10 + 125]);
  });

  it("works without a rhythm strip", () => {
    const L = buildLayout<Slot>({ layout: "3x4", duration: 10, speed: 25, gain: 10, grid, rhythm: null });
    expect(L.panels).toHaveLength(12);
    expect(L.heightMm).toBe(120);
  });
});

describe("which samples each 3x4 cell shows", () => {
  it("splits 10 s at 500 Hz into four contiguous 1250-sample columns", () => {
    const L = layout3x4(10);
    const ranges = L.panels.filter((p) => p.kind === "cell" && p.row === 0).map((p) => panelSampleRange(p.t0, p.t1, 500, 5000));
    expect(ranges).toEqual([
      [0, 1250],
      [1250, 2500],
      [2500, 3750],
      [3750, 5000],
    ]);
    const r = L.panels.find((p) => p.kind === "rhythm")!;
    expect(panelSampleRange(r.t0, r.t1, 500, 5000)).toEqual([0, 5000]);
  });

  it("covers every sample exactly once for awkward sampling rates", () => {
    for (const fs of [250, 257, 360, 500, 1000, 128, 99.5]) {
      const n = Math.floor(fs * 10);
      const L = layout3x4(n / fs);
      const cols = L.panels.filter((p) => p.kind === "cell" && p.row === 0).map((p) => panelSampleRange(p.t0, p.t1, fs, n));
      expect(cols[0][0]).toBe(0);
      for (let c = 1; c < 4; c++) expect(cols[c][0]).toBe(cols[c - 1][1]);
      expect(cols[3][1]).toBe(n);
    }
  });

  it("leaves later columns empty for a record shorter than 2.5 s", () => {
    const fs = 500;
    const n = 1000; // 2 s
    const L = layout3x4(n / fs);
    expect(L.pages).toHaveLength(1);
    const cols = L.panels.filter((p) => p.kind === "cell" && p.row === 1).map((p) => panelSampleRange(p.t0, p.t1, fs, n));
    expect(cols).toEqual([
      [0, 1000],
      [1000, 1000],
      [1000, 1000],
      [1000, 1000],
    ]);
  });

  it("maps later pages to later samples", () => {
    const L = layout3x4(30);
    const p = L.panels.find((q) => q.page === 1 && q.kind === "cell" && q.col === 3)!;
    expect(panelSampleRange(p.t0, p.t1, 500, 15000)).toEqual([8750, 10000]);
  });
});

describe("12x1 and single layouts", () => {
  it("12x1 shows every lead for the whole record", () => {
    const L = buildLayout<Slot>({ layout: "12x1", duration: 10, speed: 25, gain: 10, strips });
    expect(L.panels).toHaveLength(12);
    expect(L.widthMm).toBe(10 + 250 + 5);
    expect(L.heightMm).toBe(12 * 40);
    L.panels.forEach((p, i) => {
      expect([p.t0, p.t1, p.row, p.slot.label]).toEqual([0, 10, i, strips[i].label]);
      expect(p.baselineMm).toBe(i * 40 + 25);
    });
  });

  it("single lead uses a taller row", () => {
    const L = buildLayout<Slot>({ layout: "single", duration: 600, speed: 50, gain: 20, strip: { label: "V2" } });
    expect(L.panels).toHaveLength(1);
    expect(L.heightMm).toBe(120);
    expect(L.widthMm).toBe(15 + 600 * 50 + 5);
  });
});

describe("time and amplitude on the paper, for every speed and gain", () => {
  it("time <-> x", () => {
    for (const speed of SPEEDS) {
      const L = buildLayout<Slot>({ layout: "12x1", duration: 10, speed, gain: 10, strips });
      const p = L.panels[0];
      expect(panelTimeToX(p, 0, speed)).toBe(calibrationColumnMm(speed));
      expect(panelTimeToX(p, 1, speed) - panelTimeToX(p, 0, speed)).toBeCloseTo(speed, 12);
      expect(panelXToTime(p, panelTimeToX(p, 7.3, speed), speed)).toBeCloseTo(7.3, 12);
      // On screen: 1 s = speed * pxPerMm CSS px.
      const v = vp({ pxPerMm: 4.49 });
      const a = paperToScreen({ xMm: panelTimeToX(p, 2, speed), yMm: 0 }, v);
      const b = paperToScreen({ xMm: panelTimeToX(p, 3, speed), yMm: 0 }, v);
      expect(b.x - a.x).toBeCloseTo(speed * 4.49, 9);
    }
  });

  it("mV <-> y", () => {
    for (const gain of GAINS) {
      const L = layout3x4(10, 25, gain);
      for (const p of L.panels) {
        expect(p.baselineMm - panelMvToY(p, 1, gain)).toBeCloseTo(gain, 12);
        expect(panelYToMv(p, panelMvToY(p, -0.42, gain), gain)).toBeCloseTo(-0.42, 12);
        expect(panelYToMv(p, p.baselineMm, gain)).toBe(0);
      }
    }
  });

  it("paper x -> record time across 3x4 pages, snapping calibration columns to the page start", () => {
    const L = layout3x4(30);
    expect(paperXToTime(L, 10)).toBe(0);
    expect(paperXToTime(L, 3)).toBe(0); // calibration column
    expect(paperXToTime(L, 10 + 62.5)).toBe(2.5);
    expect(paperXToTime(L, 259.99)).toBeCloseTo(9.9996, 4);
    expect(paperXToTime(L, 262)).toBe(10); // page 2 calibration column
    expect(paperXToTime(L, 270 + 25)).toBe(11);
    expect(paperXToTime(L, 99999)).toBe(30);
  });

  it("paperXForTime inverts paperXToTime", () => {
    for (const speed of SPEEDS) {
      const L3 = layout3x4(60, speed);
      const L12 = buildLayout<Slot>({ layout: "12x1", duration: 60, speed, gain: 10, strips });
      for (const t of [0, 1.234, 9.99, 10, 25.5, 59]) {
        expect(paperXToTime(L3, paperXForTime("3x4", t, speed))).toBeCloseTo(t, 9);
        expect(paperXToTime(L12, paperXForTime("12x1", t, speed))).toBeCloseTo(t, 9);
      }
    }
  });

  it("hit-tests panels and ignores calibration columns", () => {
    const L = layout3x4(10);
    expect(panelAt(L, { xMm: 5, yMm: 20 })).toBeNull();
    expect(panelAt(L, { xMm: 11, yMm: 20 })?.slot.label).toBe("I");
    expect(panelAt(L, { xMm: 10 + 62.5 + 1, yMm: 45 })?.slot.label).toBe("aVL");
    expect(panelAt(L, { xMm: 200, yMm: 150 })?.kind).toBe("rhythm");
    expect(panelAt(L, { xMm: 262, yMm: 20 })).toBeNull();
    expect(panelAt(L, { xMm: 50, yMm: 161 })).toBeNull();
  });
});

describe("viewport", () => {
  it("screen <-> paper are inverses", () => {
    const v = vp({ pxPerMm: 3.3, panXmm: 12.5, panYmm: -4 });
    const pt = screenToPaper(123, 45, v);
    const back = paperToScreen(pt, v);
    expect(back.x).toBeCloseTo(123, 9);
    expect(back.y).toBeCloseTo(45, 9);
  });

  it("centres a paper narrower than the view and clamps a wider one", () => {
    expect(clampPan(50, 100, 800, 4)).toBe(-50); // view 200 mm, paper 100 mm
    expect(clampPan(-30, 1000, 800, 4)).toBe(0);
    expect(clampPan(950, 1000, 800, 4)).toBe(800);
    expect(clampPan(300, 1000, 800, 4)).toBe(300);
  });

  it("zooming keeps the paper point under the pointer still", () => {
    const v = vp({ pxPerMm: 4, panXmm: 100 });
    const before = screenToPaper(300, 200, v);
    const z = zoomAt(v, 6, 300, 200, 2000, 500);
    const after = screenToPaper(300, 200, z);
    expect(z.pxPerMm).toBe(6);
    expect(after.xMm).toBeCloseTo(before.xMm, 9);
    expect(after.yMm).toBeCloseTo(before.yMm, 9);
  });

  it("limits zoom", () => {
    expect(zoomAt(vp(), 1000, 0, 0, 2000, 500).pxPerMm).toBe(MAX_PX_PER_MM);
    expect(zoomAt(vp(), 0.01, 0, 0, 2000, 500).pxPerMm).toBe(MIN_PX_PER_MM);
    expect(clampViewport(vp({ pxPerMm: 99 }), 100, 100).pxPerMm).toBe(MAX_PX_PER_MM);
  });

  it("fit scale fills the width within sane limits", () => {
    expect(fitPxPerMm(1190, 265)).toBeCloseTo(1190 / 265, 12);
    expect(fitPxPerMm(100, 265)).toBe(1);
    expect(fitPxPerMm(10000, 265)).toBe(8);
    expect(fitPxPerMm(0, 265)).toBe(1);
    expect(referenceWidthMm("3x4", 2)).toBe(265);
    expect(referenceWidthMm("12x1", 600)).toBe(265);
    expect(referenceWidthMm("12x1", 2)).toBe(10 + 50 + 5);
  });

  it("only asks for samples that are on screen (long records)", () => {
    const L = buildLayout<Slot>({ layout: "12x1", duration: 600, speed: 25, gain: 10, strips });
    const p = L.panels[0];
    const v = vp({ pxPerMm: 4, panXmm: 10 + 100 * 25, widthPx: 1000 }); // 100 s in, 250 mm = 10 s wide
    const r = visiblePanelSamples(p, v, 25, 500, 300000)!;
    expect(r[0]).toBeGreaterThanOrEqual(100 * 500 - 2);
    expect(r[1]).toBeLessThanOrEqual(110 * 500 + 3);
    expect(r[1] - r[0]).toBeLessThan(5010);
    expect(visiblePanelSamples(p, vp({ panXmm: 0, panYmm: 5000 }), 25, 500, 300000)).toBeNull();
  });
});
