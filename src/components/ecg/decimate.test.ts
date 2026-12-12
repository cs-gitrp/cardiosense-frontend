import { describe, expect, it } from "vitest";
import { bucketMax, decimateMinMax } from "./decimate";

describe("decimateMinMax", () => {
  it("keeps the true peak and trough of every bucket", () => {
    const v = new Float32Array(1000);
    v[123] = 1.5; // a narrow R wave
    v[777] = -0.9; // a narrow S wave
    const b = decimateMinMax(v, 0, 1000, 10);
    expect(b.count).toBe(100);
    expect(Math.max(...Array.from(b.max))).toBeCloseTo(1.5, 6);
    expect(Math.min(...Array.from(b.min))).toBeCloseTo(-0.9, 6);
    expect(b.max[12]).toBeCloseTo(1.5, 6);
    expect(b.min[77]).toBeCloseTo(-0.9, 6);
  });

  it("marks buckets with only missing samples as gaps", () => {
    const v = new Float32Array(40).fill(0.2);
    for (let i = 10; i < 20; i++) v[i] = NaN;
    const b = decimateMinMax(v, 0, 40, 10);
    expect(Array.from(b.valid)).toEqual([1, 0, 1, 1]);
    expect(b.first[2]).toBeCloseTo(0.2, 6);
  });

  it("handles fractional bucket sizes and partial ranges", () => {
    const v = Float32Array.from({ length: 100 }, (_, i) => i);
    const b = decimateMinMax(v, 10, 30, 2.5);
    expect(b.count).toBe(8);
    expect(b.first[0]).toBe(10);
    expect(b.last[b.count - 1]).toBe(29);
    expect(decimateMinMax(v, 50, 50, 3).count).toBe(0);
  });

  it("bucketMax takes the largest value", () => {
    const v = Float32Array.from([0, 0.2, 0.9, 0.1, 0, 0, 0.4, 0]);
    expect(Array.from(bucketMax(v, 0, 8, 4).max).map((x) => Math.round(x * 10) / 10)).toEqual([0.9, 0.4]);
  });

  it("aligns buckets to absolute samples, so panning does not regroup them (no shimmer)", () => {
    const v = Float32Array.from({ length: 500 }, (_, i) => Math.sin(i * 0.37) + (i % 7) * 0.01);
    const spb = 3.7;
    const a = decimateMinMax(v, 0, 500, spb);
    const b = decimateMinMax(v, 123, 400, spb);
    const byStart = new Map(Array.from(a.start).map((s, k) => [s, k]));
    let matched = 0;
    for (let k = 1; k < b.count - 1; k++) {
      const j = byStart.get(b.start[k]);
      expect(j).toBeDefined();
      expect(b.end[k]).toBe(a.end[j!]);
      expect(b.min[k]).toBe(a.min[j!]);
      expect(b.max[k]).toBe(a.max[j!]);
      matched++;
    }
    expect(matched).toBeGreaterThan(60);
    // Buckets tile the range with no gaps or overlaps.
    expect(b.start[0]).toBe(123);
    expect(b.end[b.count - 1]).toBe(400);
    for (let k = 1; k < b.count; k++) expect(b.start[k]).toBe(b.end[k - 1]);
  });
});
