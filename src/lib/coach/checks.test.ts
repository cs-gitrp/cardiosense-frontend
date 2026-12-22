import { describe, expect, it } from "vitest";
import { findPage, glance, glareLeads, movement, pose, readFrame, type CheckName, type Reading } from "./checks";
import { luma, type Pt, type Quad } from "./image";
import { crop, cut, placed, scene } from "./testpages";
import { readScene } from "./testread";

const T = { timeout: 120_000 };
const bad = (r: Reading) => (Object.keys(r.checks) as CheckName[]).filter((k) => !r.checks[k].ok).sort();
const gap = (a: Quad, b: Quad) => Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1])));

describe("finding the sheet", T, () => {
  const cases: [string, Quad, Partial<Parameters<typeof scene>[0]>][] = [
    ["flat on a wooden desk", placed(0.85), {}],
    ["turned 12 degrees", placed(0.72, 12), {}],
    ["seen from an angle", placed(0.8, 0, 0.2), {}],
    ["on a nearly black desk", placed(0.8), { desk: [20, 20, 22] }],
    ["on a white desk", placed(0.8), { desk: [214, 212, 208] }],
    ["half in shadow", placed(0.8), { shadow: { from: 0.5, keep: 0.5 } }],
    ["green paper", placed(0.8), { paper: [205, 236, 216], grid: [110, 180, 140] }],
  ];
  it.each(cases)("%s: the corners are right to 1.5% of the picture", (_n, quad, o) => {
    const p = findPage(cut(scene({ quad, ...o })));
    expect(p).not.toBeNull();
    expect(gap(p!.quad, quad)).toBeLessThan(0.015);
    expect(p!.cut).toEqual([false, false, false, false]);
  });
  it("finds nothing on an empty desk", () => {
    expect(findPage(cut(scene({ quad: [[2, 2], [3, 2], [3, 3], [2, 3]] })))).toBeNull();
  });
  it("says which edge runs off the picture", () => {
    const q = placed(0.8).map(([x, y]) => [x + 0.2, y] as Pt) as Quad;
    expect(findPage(cut(scene({ quad: q })))!.cut).toEqual([false, true, false, false]);
  });
});

describe("each check on a page with one known fault", T, () => {
  it("a good page has no complaint", () => {
    const r = readScene({ quad: placed(0.86) });
    expect(bad(r)).toEqual([]);
    // the sheet is 297 mm long and 0.86 of 1600 px
    expect(r.pxPerMm! / ((0.86 * 1600) / 297)).toBeCloseTo(1, 1);
    expect(Math.abs(r.grid!.angle)).toBeLessThan(1.5);
  });
  it.each([
    ["too far away", { quad: placed(0.45) }, ["near"]],
    ["turned 20 degrees", { quad: placed(0.75, 20) }, ["level"]],
    ["from a steep angle", { quad: placed(0.8, 0, 0.36) }, ["level"]],
    ["cut off all round", { quad: placed(1.2) }, ["whole"]],
    ["out of focus", { blur: 5 }, ["sharp"]],
    ["a dark room", { gain: 0.2, noise: 5 }, ["light"]],
    ["a hard shadow", { shadow: { from: 0.6, keep: 0.25 } }, ["shadow"]],
    ["a lamp's reflection", { glare: { x: 0.3, y: 0.6, r: 0.2 } }, ["glare"]],
  ] as const)("%s: only that is reported", (_n, o, want) => {
    expect(bad(readScene(o as Parameters<typeof readScene>[0]))).toEqual([...want]);
  });
  it("a page standing on its short side is not upright", () => {
    const w = 1200, h = 1600, W = 0.6, H = (0.6 * w * (297 / 210)) / h;
    // the page's top left is at the picture's top right: turned clockwise
    const q: Quad = [[0.5 + W / 2, 0.5 - H / 2], [0.5 + W / 2, 0.5 + H / 2], [0.5 - W / 2, 0.5 + H / 2], [0.5 - W / 2, 0.5 - H / 2]];
    expect(bad(readScene({ w, h, quad: q }))).toContain("upright");
  });
  it("sharpness falls steadily with blur and hardly moves with exposure", () => {
    const v = [0, 1, 2, 4, 8].map((blur) => readScene({ blur }).checks.sharp.value!);
    for (let i = 1; i < v.length; i++) expect(v[i]).toBeLessThan(v[i - 1]);
    const dim = readScene({ blur: 2, gain: 0.5 }).checks.sharp.value!;
    expect(dim / v[2]).toBeGreaterThan(0.85);
    expect(dim / v[2]).toBeLessThan(1.15);
  });
  it("sensor noise does not pass for sharpness", () => {
    expect(readScene({ blur: 4, noise: 6 }).checks.sharp.ok).toBe(false);
  });
  it("a typed letter has no ECG grid", () => {
    expect(readScene({ ecg: false }).grid).toBeNull();
  });
});

describe("glare and leads", T, () => {
  it("names the leads under the reflection", () => {
    const quad = placed(0.86), r = readScene({ quad, glare: { x: 0.62, y: 0.35, r: 0.09 } });
    expect(r.light!.glare).toBeGreaterThan(0.01);
    // a 3x4 block over the whole sheet: the third column is V1 to V3, and 0.35 down is the second row
    const l = glareLeads(r.light!, r.page!.quad, "3x4", quad);
    expect(l).toContain("V2");
    expect(l.every((x) => ["V1", "V2", "V3"].includes(x))).toBe(true);
  });
  it("white paper alone is not glare", () => {
    expect(readScene({ paper: [252, 252, 252] }).checks.glare.ok).toBe(true);
  });
});

describe("steadiness", T, () => {
  const at = (dx: number, dy = 0) => glance(luma(cut(scene({ quad: placed(0.8).map(([x, y]) => [x + dx, y + dy] as Pt) as Quad }))));
  it("measures how far the view slid, in picture widths a second", () => {
    expect(movement(at(0), at(0), 100)).toBeLessThan(0.02);
    expect(movement(at(0), at(0.02), 100)).toBeCloseTo(0.2, 1);
    expect(movement(at(0), at(0, 0.02), 100)).toBeCloseTo((0.02 * 0.75 * 10), 1);
  });
  it("the first frame is never steady: nothing to compare it with", () => {
    const full = scene({}), small = cut(full);
    const r = readFrame({ small, patches: [crop(full, 700, 600, 192)], patchScale: 1600, width: full.w, height: full.h, at: 0 }, null);
    expect(r.checks.steady.ok).toBe(false);
  });
});

it("pose reads a known placement", () => {
  const p = pose(placed(0.7, 10), 1600, 1200);
  expect(p.turn).toBeCloseTo(10, 0);
  expect(p.skew).toBeLessThan(0.01);
  expect(p.longSidePx).toBeCloseTo(0.7 * 1600, 0);
  expect(p.tall).toBe(false);
});
