import { describe, expect, it } from "vitest";
import norm from "../../../public/examples/ptbxl00057_norm.json";
import type { Analysis } from "@/lib/cardiosense/types";
import {
  beatTimings, buildSee, classifyRhythm, detectBeats, leadsFromDisplay, medianBeat, rhythmOf, sampleAt, steady,
} from "./index";
import { evenly, synthetic } from "./synthetic";

const prep = (d: ReturnType<typeof synthetic>) => {
  const r = leadsFromDisplay(d);
  if (!r.ok) throw new Error(r.problem);
  return r.set;
};

describe("leads from the display signal", () => {
  it("reads the twelve leads and says what is missing or flat", () => {
    const d = synthetic({ beats: evenly(0.5, 0.8, 10), dropLeads: ["V3"] });
    d.signal.forEach((row) => { row[5] = 0.2; }); // aVF flat
    const set = prep(d);
    expect(set.unusable.sort()).toEqual(["V3", "aVF"]);
    expect(set.leads.II).toBeTruthy();
  });
  it("rebuilds a missing limb lead from the other two (II = I + III)", () => {
    const d = synthetic({ beats: evenly(0.5, 0.8, 10), dropLeads: ["II"] });
    const set = prep(d);
    expect(set.derived).toEqual(["II"]);
    const full = prep(synthetic({ beats: evenly(0.5, 0.8, 10) }));
    // the synthetic leads are not exactly Einthoven-consistent, but the R peak must be in the same place
    const argmax = (x: Float64Array) => { let k = 0; for (let i = 0; i < 500; i++) if (x[i] > x[k]) k = i; return k; };
    expect(Math.abs(argmax(set.leads.II!) - argmax(full.leads.II!))).toBeLessThan(5);
  });
  it("refuses nothing, too short, or all flat", () => {
    expect(leadsFromDisplay(null)).toEqual({ ok: false, problem: "no-signal" });
    expect(leadsFromDisplay(synthetic({ seconds: 2, beats: [0.5, 1.3] }))).toEqual({ ok: false, problem: "too-short" });
    const flat = synthetic({ beats: [] });
    expect(leadsFromDisplay(flat)).toEqual({ ok: false, problem: "flat" });
  });
  it("reads volts as volts", () => {
    const d = synthetic({ beats: evenly(0.5, 0.8, 10) });
    const v = { ...d, units: "V", signal: d.signal.map((r) => r.map((x) => (x === null ? null : x / 1000))) };
    expect(prep(v).leads.II![250]).toBeCloseTo(prep(d).leads.II![250], 6);
  });
});

describe("beat detection", () => {
  it("finds every beat of a regular rhythm within 20 ms", () => {
    const truth = evenly(0.4, 0.75, 9.8);
    const set = prep(synthetic({ beats: truth, noise: 0.02 }));
    const peaks = detectBeats(set).map((p) => p / set.fs);
    expect(peaks.length).toBe(truth.length);
    peaks.forEach((p, i) => expect(Math.abs(p - truth[i])).toBeLessThan(0.02));
  });
  it("does not count tall T waves as beats", () => {
    const d = synthetic({ beats: evenly(0.4, 0.9, 9.8) });
    const set = prep(d);
    expect(detectBeats(set).length).toBe(evenly(0.4, 0.9, 9.8).length);
  });
  it("finds a slow, wide beat after a long gap by searching back, and leaves a spike of noise there alone", () => {
    const truth = [0.5, 1.3, 2.1, 2.9, 3.7, 4.5, 5.3, 6.1, 6.9, 7.7], sixth = (d: ReturnType<typeof synthetic>, by: number) => {
      const set = prep(d);
      for (const x of Object.values(set.leads)) for (let i = 2100; i < 2480; i++) x![i] *= by;
      return detectBeats(set).map((i) => i / set.fs);
    };
    const wide = sixth(synthetic({ beats: truth, wide: [5] }), 0.45);   // half the height, a fifth of the slope
    expect(wide).toHaveLength(truth.length); expect(Math.abs(wide[5] - 4.5)).toBeLessThan(0.05);
    const spike = sixth(synthetic({ beats: truth }), 0.17);             // as steep as that, a sixth of the height
    expect(spike).toHaveLength(truth.length - 1); expect(spike.some((t) => t > 4 && t < 5)).toBe(false);
  });
});

describe("mains hum and pacing spikes", () => {
  const truth = evenly(0.4, 0.8, 9.8);
  for (const mains of [50, 60]) it(`finds the same beats under ${mains} Hz hum`, () => {
    const set = prep(synthetic({ beats: truth, noise: 0.02 }));
    Object.values(set.leads).forEach((x, k) => { for (let i = 0; i < x!.length; i++) x![i] += (k % 3 ? 0.35 : 0.6) * Math.sin((2 * Math.PI * mains * i) / set.fs + k); });
    const drawn = Float64Array.from(set.leads.II!), peaks = detectBeats(set).map((i) => i / set.fs);
    expect(peaks).toHaveLength(truth.length); peaks.forEach((p, i) => expect(Math.abs(p - truth[i])).toBeLessThan(0.02));
    expect(set.leads.II).toEqual(drawn);   // the trace itself is never cleaned
  });
  it("leaves a lead without hum exactly as it was", () => {
    const set = prep(synthetic({ beats: truth, noise: 0.02 })), quiet = steady(set);
    for (const [l, x] of Object.entries(set.leads)) expect(quiet[l as "II"]).toEqual(x);
  });
  it("marks the beat, not the pacemaker's spike before it", () => {
    const set = prep(synthetic({ beats: truth }));
    for (const x of Object.values(set.leads)) for (const t of truth) { const i = Math.round((t - 0.14) * set.fs); x![i] += 3; }
    const peaks = detectBeats(set).map((i) => i / set.fs);
    expect(peaks).toHaveLength(truth.length); peaks.forEach((p, i) => expect(Math.abs(p - truth[i])).toBeLessThan(0.02));
  });
});

describe("rhythm", () => {
  const fs = 500;
  const at = (ts: number[]) => ts.map((t) => Math.round(t * fs));
  it("calls an even rhythm regular, with its rate", () => {
    const r = classifyRhythm(at(evenly(0.5, 0.8, 10)), fs, 10);
    expect(r.regularity).toBe("regular");
    expect(r.rateBpm).toBeCloseTo(75, 0);
    expect(r.earlyCount).toBe(0);
  });
  it("marks an early beat with its compensatory pause, and keeps the rhythm regular", () => {
    const ts = [0.5, 1.3, 2.1, 2.9, 3.35, 4.5, 5.3, 6.1, 6.9, 7.7, 8.5];
    const r = classifyRhythm(at(ts), fs, 10);
    expect(r.regularity).toBe("early-beats");
    expect(r.earlyCount).toBe(1);
    expect(r.beats[4].early).toBe(true);
    expect(r.beats.filter((b) => b.early)).toHaveLength(1);
  });
  it("calls randomly spaced beats irregular", () => {
    const ts = [0.3, 0.85, 1.9, 2.4, 3.3, 3.75, 4.9, 5.5, 6.1, 7.2, 7.65, 8.6, 9.4];
    const r = classifyRhythm(at(ts), fs, 10);
    expect(r.regularity).toBe("irregular");
    expect(r.beats.some((b) => b.early)).toBe(false);
  });
  it("needs three beats to judge spacing", () => {
    expect(classifyRhythm(at([1, 2]), fs, 10).regularity).toBe("too-few");
  });
  it("tells a different-shaped beat from the usual ones", () => {
    const ts = evenly(0.5, 0.8, 9.8);
    const set = prep(synthetic({ beats: ts, wide: [5] }));
    const r = rhythmOf(set, detectBeats(set));
    expect(r.differentCount).toBe(1);
    expect(r.beats[5].shape).toBe("different");
  });
});

describe("median beat and timings", () => {
  it("rebuilds the beat's shape and finds the QRS around R", () => {
    const ts = evenly(0.5, 0.8, 9.8);
    const set = prep(synthetic({ beats: ts, noise: 0.03, wide: [4] }));
    const r = rhythmOf(set, detectBeats(set));
    const mb = medianBeat(set, r)!;
    expect(mb.nBeats).toBe(ts.length - 1); // the wide beat is left out
    const ii = mb.leads.II!;
    expect(ii[mb.pre]).toBeCloseTo(1.2, 1); // R amplitude, noise averaged out
    const t = beatTimings(mb, null, r);
    expect(t.qrsOn).toBeLessThan(0);
    expect(t.qrsOff).toBeGreaterThan(0);
    expect(t.qrsMs).toBeGreaterThan(20);
    expect(t.qrsMs).toBeLessThan(80);
    expect(t.source).toEqual({ pr: "none", qrs: "estimated", qt: "estimated" });
    expect(t.pOn).toBeNull();
  });
  it("prefers the API's measured PR, QRS and QT", () => {
    const set = prep(synthetic({ beats: evenly(0.5, 0.8, 9.8) }));
    const r = rhythmOf(set, detectBeats(set));
    const mb = medianBeat(set, r)!;
    const t = beatTimings(mb, { ok: true, pr_ms: 160, qrs_ms: 90, qt_ms: 380 }, r);
    expect(t.qrsMs).toBeCloseTo(90);
    expect(t.prMs).toBeCloseTo(160);
    expect(t.qtMs).toBeCloseTo(380);
    expect(t.pOff! - t.pOn!).toBe(100);
    expect(t.source).toEqual({ pr: "measured", qrs: "measured", qt: "measured" });
    expect(sampleAt(mb, 0)).toBe(mb.pre);
  });
  it("needs two full beats", () => {
    const set = prep(synthetic({ seconds: 3, beats: [1.5] }));
    expect(medianBeat(set, rhythmOf(set, detectBeats(set)))).toBeNull();
  });
});

describe("on the stored example", () => {
  it("counts its beats and centres the QRS where the API measured it", () => {
    const s = buildSee(norm as unknown as Analysis);
    if (!s.ok) throw new Error(s.problem);
    expect(s.rhythm.beats.length).toBeGreaterThanOrEqual(10);
    expect(s.rhythm.beats.length).toBeLessThanOrEqual(11);
    expect(s.rhythm.regularity).toBe("regular");
    expect(s.rhythm.rateBpm!).toBeCloseTo(64.8, -1);
    expect(s.timings.qrsMs).toBeCloseTo(86.6, 0);
    expect(s.timings.source.pr).toBe("measured");
    expect(s.vcg?.mode).toBe("3d");
  });
  it("says why when the recording can't be used", () => {
    const flat = { ...(norm as unknown as Analysis), display: { ...norm.display, signal: norm.display.signal.map((r) => r.map(() => 0)) } };
    expect(buildSee(flat)).toMatchObject({ ok: false, problem: "flat" });
  });
});
