import { describe, expect, it } from "vitest";
import type { Display } from "@/lib/cardiosense/types";
import { PAPER, calPath, leadPath, pathBounds, traceLayout, unitScale } from "./paper";

const LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];

/** 10 s at 500 Hz: every lead a 1 mV square step from 0 s to 1 s, then zero. */
function steps(units = "mV", scale = 1): Display {
  const fs = 500;
  const signal = Array.from({ length: 10 * fs }, (_, i) => LEADS.map(() => (i < fs ? 1 * scale : 0)));
  return { fs, units, leads: LEADS, signal };
}

describe("doctor page trace geometry", () => {
  it("is 25 mm/s and 10 mm/mV", () => {
    const d = leadPath(steps(), 1, 0, 2.5, 10, 20);
    const b = pathBounds(d);
    // 2.5 s of samples span 2.5 × 25 mm (less one sample)
    expect(b.maxX - b.minX).toBeCloseTo(2.5 * 25 - 25 / 500, 6);
    // the 1 mV step sits 10 mm above the baseline
    expect(b.minY).toBeCloseTo(20 - 10, 6);
    expect(b.maxY).toBeCloseTo(20, 6);
  });

  it("draws a 1 mV × 200 ms calibration pulse: 10 mm tall, 5 mm wide", () => {
    const b = pathBounds(calPath(20));
    expect(b.maxY - b.minY).toBe(10);
    const xs = Array.from(calPath(20).matchAll(/H([\d.]+)/g)).map((m) => Number(m[1]));
    expect(xs[1] - xs[0]).toBeCloseTo(PAPER.calSeconds * PAPER.speed, 6);
    expect(PAPER.calSeconds * PAPER.speed).toBe(5);
  });

  it("lays out 3×4 leads of 2.5 s plus a 10 s lead II strip in 260 × 140 mm", () => {
    const L = traceLayout(steps());
    expect(L.widthMm).toBe(10 + 4 * 62.5);
    expect(L.heightMm).toBe(140);
    expect(L.cells).toHaveLength(13);
    expect(L.cells.map((c) => c.lead).slice(0, 4)).toEqual(["I", "aVR", "V1", "V4"]);
    const v4 = L.cells[3];
    expect(v4.xMm).toBe(10 + 3 * 62.5);
    expect(v4.t0).toBe(7.5);
    const rhythm = L.cells[12];
    expect(rhythm.lead).toBe("II");
    const b = pathBounds(rhythm.d);
    expect(b.maxX - b.minX).toBeCloseTo(250 - 0.05, 6);
  });

  it("converts microvolts so the step is still 10 mm, and lifts the pen over gaps", () => {
    expect(unitScale("uV")).toBe(0.001);
    const b = pathBounds(leadPath(steps("uV", 1000), 0, 0, 2, 0, 50));
    expect(b.maxY - b.minY).toBeCloseTo(10, 6);
    const gappy = steps();
    gappy.signal[100] = gappy.signal[100].map(() => null);
    const d = leadPath(gappy, 0, 0, 1, 0, 20);
    expect(d.match(/M/g)).toHaveLength(2);
  });

  it("marks leads the recording lacks instead of drawing a flat line", () => {
    const d = steps();
    d.signal = d.signal.map((row) => row.map((v, i) => (i >= 6 ? null : v)));
    const L = traceLayout(d);
    expect(L.cells.find((c) => c.lead === "V1")).toMatchObject({ recorded: false, d: "" });
    expect(L.cells.find((c) => c.lead === "I")?.recorded).toBe(true);
  });
});
