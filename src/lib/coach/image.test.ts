import { describe, expect, it } from "vitest";
import fixture from "./fixtures/frames.json";
import { fromInput, letterbox, patchWindows } from "./frames";
import { area, blur3, homography, hugQuad, hull, insideQuad, morph, orderQuad, otsu, project, quantile, type Pt, type Quad } from "./image";
import { BLOCKS, CLASSES, leadCells, leadsOf, nameLeads, type PageLayout } from "./layouts";

describe("the model's inputs match the training code (cardiosense_ml/vision/coach/frames.py)", () => {
  it.each(fixture)("$w x $h", (c) => {
    const b = letterbox(c.w, c.h);
    expect([b.scale, b.dw, b.dh, b.x, b.y]).toEqual(c.letterbox.map((v) => expect.closeTo(v, 9)));
    const p = patchWindows(c.w, c.h);
    c.patches.forEach((w, i) => { expect(p[i].x).toBeCloseTo(w[0], 6); expect(p[i].y).toBeCloseTo(w[1], 6); expect(p[i].side).toBeCloseTo(w[2], 6); });
  });
  it("the square's centre is the picture's centre", () => {
    expect(fromInput([0.5, 0.5], 1920, 1080)).toEqual([expect.closeTo(0.5, 6), expect.closeTo(0.5, 6)]);
  });
});

describe("shapes", () => {
  it("hugs a rounded, dog-eared sheet with its true corners", () => {
    const pts: Pt[] = [[10, 12], [12, 10], [90, 10], [100, 20], [100, 70], [98, 72], [12, 72], [10, 70], [50, 40]];
    const q = hugQuad(hull(pts))!;
    const want: Quad = [[10, 10], [100, 10], [100, 72], [10, 72]];
    q.forEach((p, i) => { expect(p[0]).toBeCloseTo(want[i][0], 0); expect(p[1]).toBeCloseTo(want[i][1], 0); });
    expect(area(want)).toBe(90 * 62);
  });
  it("orders corners from the top left, clockwise", () => {
    expect(orderQuad([[9, 9], [0, 9], [0, 0], [9, 0]])).toEqual([[0, 0], [9, 0], [9, 9], [0, 9]]);
  });
  it("a homography takes corners to corners and back", () => {
    const a: Quad = [[0, 0], [1, 0], [1, 1], [0, 1]], b: Quad = [[10, 20], [200, 30], [180, 150], [5, 140]];
    const h = homography(a, b)!, g = homography(b, a)!;
    a.forEach((p, i) => { const q = project(h, p); expect(q[0]).toBeCloseTo(b[i][0], 6); const r = project(g, q); expect(r[0]).toBeCloseTo(p[0], 6); expect(r[1]).toBeCloseTo(p[1], 6); });
    expect(homography(a, [[0, 0], [1, 1], [2, 2], [3, 3]])).toBeNull();
  });
  it("inside and outside", () => {
    const q: Quad = [[0, 0], [4, 1], [4, 4], [0, 3]];
    expect(insideQuad(q, 2, 2)).toBe(true);
    expect(insideQuad(q, 3.9, 0.5)).toBe(false);
  });
  it("morph closes a thin gap and drops a speck", () => {
    const w = 9, m = new Uint8Array(81).fill(1);
    for (let y = 0; y < 9; y++) m[y * w + 4] = 0;
    expect(morph(morph(m, w, 9, true, 1), w, 9, false, 1).every((v) => v === 1)).toBe(true);
    const s = new Uint8Array(81); s[40] = 1;
    expect(morph(s, w, 9, false, 1).some((v) => v === 1)).toBe(false);
  });
});

describe("numbers", () => {
  it("otsu splits two groups, and says when there are none", () => {
    const v = Float32Array.from({ length: 200 }, (_, i) => (i < 60 ? 40 + (i % 5) : 200 + (i % 5)));
    const o = otsu(v);
    expect(o.t).toBeGreaterThan(44); expect(o.t).toBeLessThan(200);
    expect(o.separation).toBeGreaterThan(0.95);
    expect(otsu(new Float32Array(50).fill(7)).separation).toBe(0);
  });
  it("quantile and blur keep the mean", () => {
    expect(quantile([10, 20, 30, 40], 0.5)).toBe(20);
    const g = { w: 5, h: 5, data: new Float32Array(25).fill(9) };
    expect(Array.from(blur3(g, 3).data).every((x) => Math.abs(x - 9) < 1e-4)).toBe(true);
  });
});

describe("layouts", () => {
  it("every printed lead has one cell and the cells tile the block", () => {
    const block: Quad = [[0.1, 0.1], [0.9, 0.2], [0.85, 0.8], [0.1, 0.9]];
    for (const c of CLASSES) {
      const cells = leadCells(c, block);
      expect(cells.map((x) => x.lead).sort()).toEqual([...leadsOf(c)].sort());
      if (c !== "none") expect(cells.reduce((s, x) => s + area(x.quad), 0)).toBeCloseTo(area(block), 6);
    }
    expect(BLOCKS["3x4" as PageLayout][1]).toEqual(["II", "aVL", "V2", "V5"]);
  });
  it("names leads the way people say them", () => {
    expect(nameLeads(["V2"])).toBe("V2");
    expect(nameLeads(["V2", "V3"])).toBe("V2 and V3");
    expect(nameLeads(["V1", "V2", "V3"])).toBe("V1, V2 and V3");
    expect(nameLeads(["I", "II", "III", "V1", "V2"])).toBe("5 leads");
  });
});
