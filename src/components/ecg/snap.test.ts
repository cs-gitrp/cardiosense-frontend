import { describe, expect, it } from "vitest";
import { compareCaliper, comparisonWords, intervalOf, qtc, snapTolMm, snapToEdge, type CaliperReference, type Edge } from "./calipers";
import { buildLayout, paperXToTime, panelTimeToX } from "./geometry";
import { GRID_3X4 } from "./leads";
import crbbb from "@/lib/cardiosense/fixtures/crbbb_criteria.json";
import type { Analysis } from "@/lib/cardiosense/types";
import { caliperReference } from "@/lib/cardiosense/caliperRef";

const strips = GRID_3X4.flat().map((label) => ({ label, signal: new Float32Array(5000), fs: 500 }));
// three beats 0.8 s apart, R at 1.0, 1.8, 2.6 s: P start −160 ms, QRS −40..+60 ms, T end +360 ms
const edges: Edge[] = [1.0, 1.8, 2.6].flatMap((r, beat) => [
  { t: r - 0.16, kind: "p_on" as const, beat }, { t: r - 0.04, kind: "qrs_on" as const, beat },
  { t: r + 0.06, kind: "qrs_off" as const, beat }, { t: r + 0.36, kind: "t_end" as const, beat },
]);
const ref: CaliperReference = { edges, ours: { pr: 120, qrs: 100, qt: 400, rr: 800 }, rrMs: 800 };

describe("calipers snap to our wave edges", () => {
  const L = buildLayout({ layout: "12x1", duration: 10, speed: 25, gain: 10, strips });
  const p = L.panels[1];
  const at = (t: number) => ({ xMm: panelTimeToX(p, t, 25), yMm: p.baselineMm });

  it("500 taps near an edge all land exactly on the nearest one; taps beyond the tolerance never move", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const tolMm = 1.5; // 60 ms at 25 mm/s
    for (let k = 0; k < 500; k++) {
      const e = edges[Math.floor(rnd() * edges.length)];
      const offMm = (rnd() * 2 - 1) * tolMm * 0.95;
      const s = snapToEdge(L, { xMm: at(e.t).xMm + offMm, yMm: p.baselineMm }, edges, tolMm);
      expect(s, `tap ${k}`).not.toBeNull();
      expect(Math.abs(paperXToTime(L, s!.pt.xMm) - s!.edge.t) * 1000).toBeLessThan(0.5);
      const tapT = e.t + offMm / 25;
      expect(Math.abs(s!.edge.t - tapT)).toBeLessThanOrEqual(Math.abs(e.t - tapT) + 1e-9);
    }
    expect(snapToEdge(L, at(1.0 + 0.06 + 0.15), edges, tolMm)).toBeNull();
  });

  it("never snaps from further than 30 ms, however far out the view is zoomed", () => {
    expect(snapTolMm(2, 25)).toBeCloseTo(0.75, 9);   // 12 px at 2 px/mm would be 6 mm = 240 ms; capped at 30 ms
    expect(snapTolMm(40, 25)).toBeCloseTo(0.3, 9);   // zoomed in, 12 px = 0.3 mm = 12 ms
    expect(comparisonWords(compareCaliper(L, at(0.94), at(1.08), ref)!)).toMatch(/^Near our QRS start and QRS end/);
    expect(compareCaliper(L, at(0.90), at(1.11), ref)).toBeNull(); // 60 ms and 50 ms off: neither end is read as ours
  });

  it("names the interval two edges span within one beat, and one RR only between neighbouring beats", () => {
    const e = (t: number, kind: Edge["kind"], beat = 0): Edge => ({ t, kind, beat });
    expect(intervalOf(e(0.84, "p_on"), e(0.96, "qrs_on"))).toBe("pr");
    expect(intervalOf(e(1.06, "qrs_off"), e(0.96, "qrs_on"))).toBe("qrs");
    expect(intervalOf(e(0.96, "qrs_on"), e(1.36, "t_end"))).toBe("qt");
    expect(intervalOf(e(0.84, "p_on"), e(1.36, "t_end"))).toBeNull();
    // found in the browser: one beat's QRS start to the next beat's T end is not a QT
    expect(intervalOf(e(0.96, "qrs_on", 0), e(2.16, "t_end", 1))).toBeNull();
    expect(compareCaliper(L, at(0.96), at(2.16), ref)!.iv).toBeNull();
    expect(compareCaliper(L, at(0.96), at(1.76), ref)!.iv).toBe("rr");
    expect(compareCaliper(L, at(0.96), at(2.56), ref)!.iv).toBeNull();
  });

  it("compares a QRS measured by hand with ours, and says a snapped one is simply ours", () => {
    const own = compareCaliper(L, at(0.965), at(1.07), ref)!; // 105 ms, each end within 40 ms of our edges
    expect(own).toMatchObject({ iv: "qrs", ours: 100, exact: false });
    expect(comparisonWords(own)).toBe("Near our QRS start and QRS end: the QRS. Ours, from the typical beat: 100 ms; yours is 5 ms longer than ours.");
    const snapped = compareCaliper(L, at(0.96), at(1.06), ref)!;
    expect(snapped.exact).toBe(true);
    expect(comparisonWords(snapped)).toMatch(/^On our QRS start and QRS end: the QRS as we measured it, 100 ms .* Turn snapping off/);
    expect(compareCaliper(L, at(1.25), at(1.55), ref)).toBeNull();
    expect(comparisonWords(compareCaliper(L, at(0.96), at(1.55), ref)!)).toBe("One end near our QRS start.");
  });

  it("corrects a QT with each formula (AHA 2009 Part IV)", () => {
    for (const f of ["bazett", "fridericia", "framingham", "hodges"] as const) expect(qtc(400, 1000, f)).toBeCloseTo(400, 6);
    expect(qtc(360, 640, "bazett")).toBeCloseTo(450, 6); // 360 / 0.8
    expect(qtc(360, 729, "fridericia")).toBeCloseTo(400, 6); // 360 / 0.9
    expect(qtc(360, 800, "framingham")).toBeCloseTo(390.8, 6); // 360 + 154 × 0.2
    expect(qtc(360, 800, "hodges")).toBeCloseTo(386.25, 6); // 360 + 1.75 × 15
  });
});

describe("our edges from a reading", () => {
  const A = crbbb as unknown as Analysis;
  it("places the typical beat's edges on ordinary beats and keeps only the numbers the reading stands by", () => {
    const r = caliperReference(A)!;
    const starts = r.edges.filter((e) => e.kind === "qrs_on");
    expect(starts.length).toBeGreaterThan(3);
    expect(new Set(starts.map((e) => e.beat)).size).toBe(starts.length);
    expect(r.ours.qrs).toBe(A.measurements.qrs_ms);
    const doubted = caliperReference({ ...A, measurements: { ...A.measurements, check: ["qrs_ms"] } } as Analysis)!;
    expect(doubted.ours.qrs).toBeUndefined();
    expect(doubted.edges.some((e) => e.kind === "qrs_on" || e.kind === "qrs_off")).toBe(false);
    expect(caliperReference({ ...A, measurements: { ok: false } } as Analysis)).toBeNull();
  });
});

describe("the tapped wave", () => {
  it("finds the P-to-QRS, the QRS or the ST-T of the beat a time falls in, and nothing between beats", async () => {
    const { waveAt } = await import("./calipers");
    expect(waveAt(edges, 0.9)).toMatchObject({ kind: "p", beat: 0 });
    expect(waveAt(edges, 1.0)).toMatchObject({ kind: "qrs", from: 0.96, to: 1.06, beat: 0 });
    expect(waveAt(edges, 2.0)).toMatchObject({ kind: "stt", beat: 1 });
    expect(waveAt(edges, 1.5)).toBeNull();
    expect(waveAt(edges.filter((e) => e.kind !== "p_on"), 0.9)).toBeNull();
  });
});
