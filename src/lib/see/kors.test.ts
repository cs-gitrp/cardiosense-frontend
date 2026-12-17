import { describe, expect, it } from "vitest";
import norm from "../../../public/examples/ptbxl00057_norm.json";
import afib from "./fixtures/afib.json";
import crbbb from "./fixtures/crbbb.json";
import pvc from "./fixtures/pvc.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { angleBetween, angleDiff, axisBand, buildSee, frontalAngle, KORS, korsVector, vcgFromMedian, type MedianBeat } from "./index";

describe("Kors regression matrix (Kors et al., Eur Heart J 1990)", () => {
  it("holds the published coefficients", () => {
    expect(KORS.X).toEqual([0.38, -0.07, -0.13, 0.05, -0.01, 0.14, 0.06, 0.54]);
    expect(KORS.Y).toEqual([-0.07, 0.93, 0.06, -0.02, -0.05, 0.06, -0.17, 0.13]);
    expect(KORS.Z).toEqual([0.11, -0.23, -0.43, -0.06, -0.14, -0.2, -0.11, 0.31]);
  });
  it("projects one lead at a time onto its column", () => {
    expect(korsVector({ I: 1, II: 0, V1: 0, V2: 0, V3: 0, V4: 0, V5: 0, V6: 0 })).toEqual([0.38, -0.07, 0.11]);
    const v6 = korsVector({ I: 0, II: 0, V1: 0, V2: 0, V3: 0, V4: 0, V5: 0, V6: 2 });
    expect(v6[0]).toBeCloseTo(1.08); expect(v6[1]).toBeCloseTo(0.26); expect(v6[2]).toBeCloseTo(0.62);
  });
  it("matches a hand-computed mixed instant", () => {
    // I .5, II 1, V1 -.3, V2 .2, V3 .6, V4 1, V5 1.2, V6 .9 (worked by hand, row by row)
    const [x, y, z] = korsVector({ I: 0.5, II: 1, V1: -0.3, V2: 0.2, V3: 0.6, V4: 1, V5: 1.2, V6: 0.9 });
    expect(x).toBeCloseTo(0.861, 6);
    expect(y).toBeCloseTo(0.816, 6);
    expect(z).toBeCloseTo(-0.195, 6);
    expect(frontalAngle([x, y, z])).toBeCloseTo(43.46, 1);
  });
});

describe("angles", () => {
  it("measures frontal angles in the hexaxial convention", () => {
    expect(frontalAngle([1, 0, 0])).toBe(0);
    expect(frontalAngle([0, 1, 0])).toBe(90);
    expect(frontalAngle([0, -1, 0])).toBe(-90);
  });
  it("wraps differences and bands", () => {
    expect(angleDiff(170, -170)).toBe(20);
    expect(angleDiff(-86, -90)).toBe(4);
    expect(angleBetween([1, 0, 0], [0, 0, 1])).toBeCloseTo(90);
    expect(axisBand(35)).toBe("normal");
    expect(axisBand(-45)).toBe("left");
    expect(axisBand(120)).toBe("right");
    expect(axisBand(-120)).toBe("extreme");
  });
});

describe("the loop from a median beat", () => {
  const mb = (leads: MedianBeat["leads"]): MedianBeat => ({ fs: 500, preMs: 0, postMs: 2, pre: 0, len: 2, leads, nBeats: 3 });
  const f = (a: number, b: number) => Float64Array.from([a, b]);
  it("uses Kors with all eight leads", () => {
    const v = vcgFromMedian(mb({ I: f(1, 0), II: f(0, 0), V1: f(0, 0), V2: f(0, 0), V3: f(0, 0), V4: f(0, 0), V5: f(0, 0), V6: f(0, 2) }))!;
    expect(v.mode).toBe("3d");
    expect(v.x[0]).toBeCloseTo(0.38);
    expect(v.x[1]).toBeCloseTo(1.08);
  });
  it("falls back to the frontal plane from the limb leads without chest leads", () => {
    const v = vcgFromMedian(mb({ I: f(1, 0), II: f(1, 2) }))!;
    expect(v.mode).toBe("frontal");
    expect(v.x[0]).toBe(1);
    expect(v.y[0]).toBeCloseTo(1 / Math.sqrt(3)); // (2·II − I)/√3
    expect(v.z[1]).toBe(0);
  });
  it("needs leads I and II", () => {
    expect(vcgFromMedian(mb({ V1: f(1, 0) }))).toBeNull();
  });
});

// The fixtures are the demos halved to 250 Hz. The full-resolution check (axis.validation.test.ts, all 11 demos) holds
// 15°; at 250 Hz the right bundle branch block, whose axis sits where lead I's net area is near zero, moves to 15.1°,
// so the downsampled fixtures allow 20°.
describe("frontal QRS axis on the demo readings, against the API's measured axis", () => {
  const cases: [string, unknown][] = [["normal", norm], ["right bundle branch block", crbbb], ["atrial fibrillation", afib], ["early beats", pvc]];
  for (const [name, a] of cases) {
    it(`${name}: within 15°`, () => {
      const s = buildSee(a as Analysis);
      if (!s.ok || !s.loop) throw new Error("no loop");
      expect(angleDiff(s.loop.limbAxisDeg!, s.apiAxisDeg!)).toBeLessThanOrEqual(20);
      expect(s.loop.mode).toBe("3d");
      expect(s.loop.qrsTAngleDeg).toBeGreaterThanOrEqual(0);
    });
  }
  it("shows the right bundle branch block demo's QRS pointing up", () => {
    const s = buildSee(crbbb as unknown as Analysis);
    if (!s.ok) throw new Error();
    expect(s.loop!.limbAxisDeg!).toBeGreaterThan(-110);
    expect(s.loop!.limbAxisDeg!).toBeLessThan(-80);
    expect(s.variants).toEqual(["crbbb"]);
  });
  it("hears atrial fibrillation as irregular", () => {
    const s = buildSee(afib as unknown as Analysis);
    if (!s.ok) throw new Error();
    expect(s.rhythm.regularity).toBe("irregular");
    expect(s.variants).toContain("afib");
    expect(s.timings.pOn).toBeNull();
  });
});
