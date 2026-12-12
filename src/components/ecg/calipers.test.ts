import { describe, expect, it } from "vitest";
import { caliperLeadLabel, formatBpm, formatMs, formatMv, measureCaliper } from "./calipers";
import { buildLayout, GAINS, panelMvToY, panelTimeToX, SPEEDS } from "./geometry";
import { GRID_3X4 } from "./leads";

const grid = GRID_3X4.map((row) => row.map((label) => ({ label })));
const strips = ["I", "II", "V1"].map((label) => ({ label }));

describe("caliper maths", () => {
  it("an R-R of 0.8 s reads 800 ms and 75 bpm at every speed", () => {
    for (const speed of SPEEDS) {
      const L = buildLayout({ layout: "12x1", duration: 10, speed, gain: 10, strips });
      const p = L.panels[1];
      const a = { xMm: panelTimeToX(p, 1.2, speed), yMm: p.baselineMm };
      const b = { xMm: panelTimeToX(p, 2.0, speed), yMm: p.baselineMm };
      const m = measureCaliper(L, a, b);
      expect(m.dtMs).toBeCloseTo(800, 9);
      expect(m.bpm).toBeCloseTo(75, 9);
      expect(m.dMv).toBe(0);
      // Order does not matter for the interval.
      expect(measureCaliper(L, b, a).dtMs).toBeCloseTo(800, 9);
    }
  });

  it("amplitude difference uses the gain (1 mV = gain mm)", () => {
    for (const gain of GAINS) {
      const L = buildLayout({ layout: "12x1", duration: 10, speed: 25, gain, strips });
      const p = L.panels[0];
      const a = { xMm: 20, yMm: panelMvToY(p, -0.2, gain) };
      const b = { xMm: 20, yMm: panelMvToY(p, 1.3, gain) };
      const m = measureCaliper(L, a, b);
      expect(m.dMv).toBeCloseTo(1.5, 9);
      expect(measureCaliper(L, b, a).dMv).toBeCloseTo(-1.5, 9);
      expect(m.dtMs).toBe(0);
      expect(m.bpm).toBeNull();
    }
  });

  it("one small box is 40 ms and 0.1 mV at 25 mm/s and 10 mm/mV", () => {
    const L = buildLayout({ layout: "12x1", duration: 10, speed: 25, gain: 10, strips });
    const m = measureCaliper(L, { xMm: 30, yMm: 30 }, { xMm: 31, yMm: 29 });
    expect(m.dtMs).toBeCloseTo(40, 9);
    expect(m.dMv).toBeCloseTo(0.1, 9);
  });

  it("intervals under 100 ms give no rate", () => {
    const L = buildLayout({ layout: "12x1", duration: 10, speed: 25, gain: 10, strips });
    expect(measureCaliper(L, { xMm: 30, yMm: 0 }, { xMm: 32, yMm: 0 }).bpm).toBeNull(); // 80 ms
    expect(measureCaliper(L, { xMm: 30, yMm: 0 }, { xMm: 32.5, yMm: 0 }).bpm).toBeCloseTo(600, 9); // 100 ms
  });

  it("measures across 3x4 columns and across pages (skipping the calibration column)", () => {
    const L = buildLayout({ layout: "3x4", duration: 20, speed: 25, gain: 10, grid, rhythm: { label: "II" } });
    const across = measureCaliper(L, { xMm: 10 + 50, yMm: 10 }, { xMm: 10 + 75, yMm: 10 });
    expect(across.dtMs).toBeCloseTo(1000, 9);
    // 9.5 s on page 1 to 10.5 s on page 2.
    const pages = measureCaliper(L, { xMm: 10 + 9.5 * 25, yMm: 10 }, { xMm: 260 + 10 + 0.5 * 25, yMm: 10 });
    expect(pages.dtMs).toBeCloseTo(1000, 9);
    expect(caliperLeadLabel(L, { xMm: 12, yMm: 10 })).toBe("I");
    expect(caliperLeadLabel(L, { xMm: 2, yMm: 10 })).toBeNull();
  });
});

describe("formatting", () => {
  it("formats readouts", () => {
    expect(formatMs(799.6)).toBe("800 ms");
    expect(formatBpm(74.6)).toBe("75 bpm");
    expect(formatBpm(null)).toBe("—");
    expect(formatMv(1.234, true)).toBe("+1.23 mV");
    expect(formatMv(-0.5, true)).toBe("−0.50 mV");
    expect(formatMv(-0.001, true)).toBe("0.00 mV");
    expect(formatMv(0.5)).toBe("0.50 mV");
  });
});
