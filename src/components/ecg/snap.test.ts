import { describe, expect, it } from "vitest";
import { compareCaliper, comparisonWords, intervalOf, qtc, snapToEdge, type CaliperReference, type Edge } from "./calipers";
import { buildLayout, paperXToTime, panelTimeToX } from "./geometry";
import { GRID_3X4 } from "./leads";
import crbbb from "@/lib/cardiosense/fixtures/crbbb_criteria.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { caliperReference } from "@/lib/cardiosense/caliperRef";

const strips = GRID_3X4.flat().map((label) => ({ label, signal: new Float32Array(5000), fs: 500 }));
// three beats 0.8 s apart, R at 1.0, 1.8, 2.6 s: P start −160 ms, QRS −40..+60 ms, T end +360 ms
const edges: Edge[] = [1.0, 1.8, 2.6].flatMap((r) => [
  { t: r - 0.16, kind: "p_on" as const }, { t: r - 0.04, kind: "qrs_on" as const }, { t: r + 0.06, kind: "qrs_off" as const }, { t: r + 0.36, kind: "t_end" as const },
]);
const ref: CaliperReference = { edges, ours: { pr: 120, qrs: 100, qt: 400, rr: 800 }, rrMs: 800 };

describe("calipers snap to our wave edges", () => {
  const L = buildLayout({ layout: "12x1", duration: 10, speed: 25, gain: 10, strips });
  const p = L.panels[1];
  const at = (t: number) => ({ xMm: panelTimeToX(p, t, 25), yMm: p.baselineMm });

  it("500 taps near an edge all land exactly on it; taps beyond the tolerance never move", () => {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const tolMm = 1.5;                                  // 60 ms at 25 mm/s
    for (let k = 0; k < 500; k++) {
      const e = edges[Math.floor(rnd() * edges.length)];
      const offMm = (rnd() * 2 - 1) * tolMm * 0.95;
      const s = snapToEdge(L, { xMm: at(e.t).xMm + offMm, yMm: p.baselineMm }, edges, tolMm);
      expect(s, `tap ${k}`).not.toBeNull();
      // it lands on the nearest edge, which is this one unless another sits closer
      const t = paperXToTime(L, s!.pt.xMm);
      expect(Math.abs(t - s!.edge.t) * 1000).toBeLessThan(0.5);
      const tapT = e.t + offMm / 25;
      expect(Math.abs(s!.edge.t - tapT)).toBeLessThanOrEqual(Math.abs(e.t - tapT) + 1e-9);
    }
    // between two edges more than the tolerance from both: no snap
    expect(snapToEdge(L, at(1.0 + 0.06 + 0.15), edges, tolMm)).toBeNull();
  });

  it("names the interval two edges span, and only one RR when no beat lies between", () => {
    const e = (t: number, kind: Edge["kind"]): Edge => ({ t, kind });
    expect(intervalOf(e(0.84, "p_on"), e(0.96, "qrs_on"))).toBe("pr");
    expect(intervalOf(e(1.06, "qrs_off"), e(0.96, "qrs_on"))).toBe("qrs");
    expect(intervalOf(e(0.96, "qrs_on"), e(1.36, "t_end"))).toBe("qt");
    expect(intervalOf(e(0.84, "p_on"), e(1.36, "t_end"))).toBeNull();
    expect(compareCaliper(L, at(0.96), at(1.76), ref)!.iv).toBe("rr");
    expect(compareCaliper(L, at(0.96), at(2.56), ref)!.iv).toBeNull();
  });

  it("compares a snapped QRS with ours in words, and says nothing when no end is on an edge", () => {
    const c = compareCaliper(L, at(0.96), at(1.06), ref)!;
    expect(c).toMatchObject({ iv: "qrs", ours: 100 });
    expect(comparisonWords(c)).toBe("From our QRS start to our QRS end: the QRS. Ours, from the typical beat: 100 ms; yours is the same as ours.");
    expect(comparisonWords({ ...c, diffMs: -6 })).toMatch(/yours is 6 ms shorter than ours\.$/);
    expect(compareCaliper(L, at(1.2), at(1.5), ref)).toBeNull();
    expect(comparisonWords(compareCaliper(L, at(0.96), at(1.5), ref)!)).toBe("One end on our QRS start.");
  });

  it("corrects a QT with each formula (AHA 2009 Part IV)", () => {
    expect(qtc(400, 1000, "bazett")).toBeCloseTo(400, 6);
    expect(qtc(400, 1000, "fridericia")).toBeCloseTo(400, 6);
    expect(qtc(400, 1000, "framingham")).toBeCloseTo(400, 6);
    expect(qtc(400, 1000, "hodges")).toBeCloseTo(400, 6);
    expect(qtc(360, 640, "bazett")).toBeCloseTo(450, 6);           // 360 / 0.8
    expect(qtc(360, 729, "fridericia")).toBeCloseTo(400, 6);       // 360 / 0.9
    expect(qtc(360, 800, "framingham")).toBeCloseTo(390.8, 6);     // 360 + 154 × 0.2
    expect(qtc(360, 800, "hodges")).toBeCloseTo(386.25, 6);        // 360 + 1.75 × 15
  });
});

describe("our edges from a reading", () => {
  const A = crbbb as unknown as Analysis;
  it("places the typical beat's edges on ordinary beats and keeps only the numbers the reading stands by", () => {
    const r = caliperReference(A)!;
    expect(r.edges.filter((e) => e.kind === "qrs_on").length).toBeGreaterThan(3);
    expect(r.ours.qrs).toBe(A.measurements.qrs_ms);
    const doubted = caliperReference({ ...A, measurements: { ...A.measurements, check: ["qrs_ms"] } } as Analysis)!;
    expect(doubted.ours.qrs).toBeUndefined();
    expect(doubted.edges.some((e) => e.kind === "qrs_on" || e.kind === "qrs_off")).toBe(false);
    expect(caliperReference({ ...A, measurements: { ok: false } } as Analysis)).toBeNull();
  });
});
