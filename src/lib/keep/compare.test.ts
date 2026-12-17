import { describe, expect, it } from "vitest";
import norm from "@/lib/cardiosense/fixtures/norm.json";
import partial from "@/lib/cardiosense/fixtures/partial.json";
import refused from "@/lib/cardiosense/fixtures/refused.json";
import type { Analysis, Call } from "@/lib/cardiosense/types";
import { HR_CHANGE_BPM, compareFindings, compareMeasure, compareReadings, readingError } from "./compare";

const clone = (x: unknown) => JSON.parse(JSON.stringify(x)) as Analysis;
const base = () => clone(norm);

function withM(a: Analysis, m: Partial<Analysis["measurements"]>) {
  a.measurements = { ...a.measurements, ...m };
  return a;
}
function setCall(a: Analysis, code: string, call: Call | null, p = 0.5) {
  const s = a.diagnosis.statements.find((x) => x.code === code)!;
  s.call = call;
  s.probability = p;
  return a;
}

describe("measurement changes", () => {
  it("calls an interval change only beyond the combined per-interval uncertainty", () => {
    const a = base();
    const ua = a.measurements.delineation!.uncertainty_ms!.qrs_ms!; // ~20.2 ms
    const t = Math.hypot(ua, ua);
    const small = withM(base(), { qrs_ms: a.measurements.qrs_ms! + t - 0.5 });
    const big = withM(base(), { qrs_ms: a.measurements.qrs_ms! + t + 0.5 });
    expect(compareMeasure(a, small, "qrs")).toMatchObject({ verdict: "same", basis: "uncertainty" });
    expect(compareMeasure(a, small, "qrs").threshold).toBeCloseTo(t, 6);
    expect(compareMeasure(a, big, "qrs").verdict).toBe("up");
    expect(compareMeasure(big, a, "qrs").verdict).toBe("down");
  });

  it("calls nothing for an interval without uncertainty (classical method)", () => {
    const a = base();
    const b = clone(partial); // classical: no uncertainty_ms
    const c = compareMeasure(a, b, "qrs");
    expect(c.verdict).toBe("uncallable");
    expect(c.threshold).toBeNull();
    expect(c.diff).toBeCloseTo(66 - a.measurements.qrs_ms!, 6);
  });

  it("uses a stated 10 bpm rule for heart rate", () => {
    const a = withM(base(), { heart_rate_bpm: 70 });
    expect(compareMeasure(a, withM(base(), { heart_rate_bpm: 79 }), "hr")).toMatchObject({ verdict: "same", threshold: HR_CHANGE_BPM, basis: "rateRule" });
    expect(compareMeasure(a, withM(base(), { heart_rate_bpm: 80 }), "hr").verdict).toBe("up");
    expect(compareMeasure(a, withM(base(), { heart_rate_bpm: 55 }), "hr").verdict).toBe("down");
  });

  it("carries the QT uncertainty through the rate corrections", () => {
    const a = withM(base(), { rr_ms: 640 });
    const u = a.measurements.delineation!.uncertainty_ms!.qt_ms!;
    expect(readingError(a, "qtcb")).toBeCloseTo(u / Math.sqrt(0.64), 6);
    expect(readingError(a, "qtcf")).toBeCloseTo(u / Math.cbrt(0.64), 6);
    expect(compareMeasure(a, a, "qtcb")).toMatchObject({ verdict: "same", basis: "propagated" });
  });

  it("never calls an axis change, and marks values missing on one side", () => {
    const a = base();
    expect(compareMeasure(a, withM(base(), { qrs_axis_deg: 90 }), "axis").verdict).toBe("uncallable");
    expect(compareMeasure(a, withM(base(), { pr_ms: null }), "pr").verdict).toBe("missing");
  });
});

describe("finding changes", () => {
  it("lists likely findings that appeared and went away, and can't-tell moves apart", () => {
    const a = base();
    const b = base();
    setCall(b, "NORM", "unlikely", 0.1);      // went away
    setCall(a, "AFIB", "unlikely", 0.02);
    setCall(b, "AFIB", "likely", 0.95);       // appeared
    setCall(a, "LVH", "unlikely", 0.1);
    setCall(b, "LVH", "can't tell", 0.3);     // unsure move
    const f = compareFindings(a, b);
    expect(f.comparable).toBe(true);
    expect(f.appeared.map((x) => x.code)).toEqual(["AFIB"]);
    expect(f.disappeared.map((x) => x.code)).toEqual(["NORM"]);
    expect(f.unsure.map((x) => [x.code, x.from, x.to])).toEqual([["LVH", "unlikely", "can't tell"]]);
    expect(f.stayed.map((x) => x.code)).toEqual(["SR"]);
    expect(compareReadings(a, b).nothingImportant).toBe(false);
  });

  it("does not compare findings when a reading wasn't read, or has no calls", () => {
    expect(compareFindings(base(), clone(refused))).toMatchObject({ comparable: false, reason: "notRead" });
    const u = base();
    u.diagnosis.statements.forEach((s) => (s.call = null));
    expect(compareFindings(base(), u)).toMatchObject({ comparable: false, reason: "uncalled" });
    expect(compareReadings(base(), clone(refused)).nothingImportant).toBe(false);
  });
});

describe("nothing important changed", () => {
  it("is said for the same reading twice, even with small wobbles and can't-tell moves", () => {
    const a = base();
    const b = withM(base(), { qrs_ms: a.measurements.qrs_ms! + 5, heart_rate_bpm: a.measurements.heart_rate_bpm! + 4 });
    setCall(b, "LVH", "can't tell", 0.3);
    const c = compareReadings(a, b);
    expect(c.nothingImportant).toBe(true);
    expect(c.sameModel).toBe(true);
    expect(c.findings.unsure).toHaveLength(1);
  });

  it("is not said when a measurement changed beyond its error", () => {
    const a = base();
    expect(compareReadings(a, withM(base(), { heart_rate_bpm: 120 })).nothingImportant).toBe(false);
  });

  it("notes when two different models read the pair", () => {
    expect(compareReadings(base(), clone(partial)).sameModel).toBe(false);
  });
});
