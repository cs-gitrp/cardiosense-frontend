import { describe, expect, it } from "vitest";
import type { Statement } from "@/lib/cardiosense/types";
import { dotAt, heartPlan, heartStateAt, levelAt, phaseAt, stillFrames, variantsFrom, type BeatTimings } from "./index";

const st = (code: string, call: Statement["call"] = "likely") => ({ code, call } as Statement);
const T: BeatTimings = {
  pOn: -220, pOff: -120, qrsOn: -40, qrsOff: 50, tOn: 160, tOff: 380, prMs: 180, qrsMs: 90, qtMs: 420, rrMs: 900,
  source: { pr: "measured", qrs: "measured", qt: "measured" },
};
const W = { start: -400, end: 560 };

describe("variants from likely findings", () => {
  it("only likely calls count", () => {
    expect(variantsFrom([st("CRBBB", "unlikely"), st("AFIB", "can't tell")]).variants).toEqual([]);
    expect(variantsFrom([st("CRBBB"), st("1AVB")])).toMatchObject({ variants: ["crbbb", "avb1"], codes: ["CRBBB", "1AVB"] });
  });
  it("tells one story: fibrillation over flutter, pacing over a bundle block", () => {
    expect(variantsFrom([st("AFLT"), st("AFIB")]).variants).toEqual(["afib"]);
    expect(variantsFrom([st("PACE"), st("CLBBB")]).variants).toEqual(["paced"]);
    expect(variantsFrom([st("ILBBB")]).variants).toEqual(["clbbb"]);
  });
});

describe("the activation sequence", () => {
  it("normal: atria at the P wave, the pause, then both ventricles in the QRS, recovery in the T", () => {
    const p = heartPlan(T, [], W);
    expect(heartStateAt(p, -300).ra).toBe(0);
    expect(heartStateAt(p, -150).ra).toBeGreaterThan(0.9);
    expect(heartStateAt(p, -150).lv).toBe(0);
    expect(heartStateAt(p, 40).lv).toBeGreaterThan(0.9);
    expect(heartStateAt(p, 40).rv).toBeGreaterThan(0.9);
    expect(heartStateAt(p, 500).lv).toBe(0);
    expect(phaseAt(T, -150)).toBe("atria");
    expect(phaseAt(T, -80)).toBe("pause");
    expect(phaseAt(T, 0)).toBe("ventricles");
    expect(phaseAt(T, 100)).toBe("hold");
    expect(phaseAt(T, 300)).toBe("recover");
    expect(phaseAt(T, 450)).toBe("rest");
  });
  it("right bundle branch block: the right ventricle lights late and its branch is blocked", () => {
    const p = heartPlan(T, ["crbbb"], W);
    const mid = T.qrsOn + 0.4 * T.qrsMs;
    expect(heartStateAt(p, mid).lv).toBeGreaterThan(0.4);
    expect(heartStateAt(p, mid).rv).toBe(0);
    expect(p.spans.rbb?.blocked).toBe(true);
    expect(heartStateAt(p, T.qrsOff).rv).toBeCloseTo(1);
  });
  it("left bundle branch block: the left ventricle lights late", () => {
    const p = heartPlan(T, ["clbbb"], W);
    const mid = T.qrsOn + 0.35 * T.qrsMs;
    expect(heartStateAt(p, mid).rv).toBeGreaterThan(0.4);
    expect(heartStateAt(p, mid).lv).toBe(0);
    expect(p.spans.lbb?.blocked).toBe(true);
  });
  it("atrial fibrillation: the atria flicker all beat long and the sinus node stays quiet", () => {
    const p = heartPlan({ ...T, pOn: null, pOff: null, prMs: null }, ["afib"], W);
    const ras = [-390, -300, -200, -100, 100, 300].map((ms) => heartStateAt(p, ms).ra);
    expect(new Set(ras.map((v) => v.toFixed(2))).size).toBeGreaterThan(3);
    expect(ras.every((v) => v > 0)).toBe(true);
    expect(heartStateAt(p, -150).sa).toBe(0);
  });
  it("a long PR is a long pause in the AV node", () => {
    const long = { ...T, pOn: -340, pOff: -240, prMs: 300 };
    const p = heartPlan(long, ["avb1"], W);
    expect(heartStateAt(p, -200).av).toBeGreaterThan(0);
    expect(heartStateAt(p, -200).lv).toBe(0);
  });
  it("WPW: a bridge lights before the QRS", () => {
    const p = heartPlan(T, ["wpw"], W);
    expect(heartStateAt(p, T.qrsOn - 5).acc).toBeGreaterThan(0.5);
    expect(heartPlan(T, [], W).spans.acc).toBeUndefined();
  });
  it("an early ventricular beat starts in the ventricle with no atria", () => {
    const p = heartPlan(T, ["pvc"], W, "early");
    expect(p.spans.ra).toBeUndefined();
    expect(heartStateAt(p, T.qrsOn + 30).lv).toBeGreaterThan(0);
    expect(heartStateAt(p, T.qrsOn + 30).rv).toBe(0);
  });
  it("the travelling dot follows the path and is absent outside it", () => {
    const p = heartPlan(T, [], W);
    expect(dotAt(p, -390)).toBeNull();
    expect(dotAt(p, -220)?.from).toBe("sa");
    expect(dotAt(p, T.qrsOn + 5)?.from).toBe("his");
  });
  it("levels ramp, hold and recover", () => {
    const s = { on: 0, full: 10, rec: 20, recEnd: 30 };
    expect(levelAt(s, -1)).toBe(0);
    expect(levelAt(s, 5)).toBeCloseTo(0.5);
    expect(levelAt(s, 15)).toBe(1);
    expect(levelAt(s, 30)).toBe(0);
  });
});

describe("still frames for reduced motion", () => {
  it("one labelled moment per phase", () => {
    expect(stillFrames(T, "sinus").map((f) => f.phase)).toEqual(["atria", "pause", "ventricles", "ventricles", "recover"]);
    expect(stillFrames(T, "fibrillation")[0].phase).toBe("rest");
  });
});

describe("fascicles, slow spread and complete block", () => {
  it("keeps one coherent story: a blocked left trunk beats a fascicle, a bundle block beats IVCD, complete block beats a long PR", () => {
    expect(variantsFrom([st("LAFB"), st("CLBBB")]).variants).toEqual(["clbbb"]);
    expect(variantsFrom([st("IVCD"), st("CRBBB")]).variants).toEqual(["crbbb"]);
    expect(variantsFrom([st("3AVB"), st("1AVB")]).variants).toEqual(["avb3"]);
    expect(variantsFrom([st("LAFB"), st("CRBBB")]).variants).toEqual(["crbbb", "lafb"]);
    expect(variantsFrom([st("PACE"), st("LAFB"), st("IVCD")]).variants).toEqual(["paced"]);
  });
  it("LAFB: the front fascicle is silent and the wave climbs to the upper left wall last", () => {
    const p = heartPlan(T, ["lafb"], W);
    expect(p.spans.laf?.blocked).toBe(true);
    expect(p.spans.lpf?.blocked).toBeFalsy();
    expect(p.path.map(([, at]) => at).slice(-3)).toEqual(["lbbEnd", "apex", "lvBase"]);
  });
  it("LPFB: the back fascicle is silent and the wave comes down from above", () => {
    const p = heartPlan(T, ["lpfb"], W);
    expect(p.spans.lpf?.blocked).toBe(true);
    expect(p.path.map(([, at]) => at).slice(-3)).toEqual(["lafEnd", "lvBase", "apex"]);
  });
  it("IVCD: nothing is blocked, but the ventricles fill in later than usual", () => {
    const usual = heartPlan(T, [], W), slow = heartPlan(T, ["ivcd"], W);
    const mid = T.qrsOn + 0.5 * T.qrsMs;
    expect(heartStateAt(slow, mid).lv).toBeLessThan(heartStateAt(usual, mid).lv);
    expect(Object.values(slow.spans).some((s) => s?.blocked)).toBe(false);
  });
  it("complete block: the atria still fire, the node passes nothing, and the dot starts below it", () => {
    const p = heartPlan(T, ["avb3"], W);
    expect(heartStateAt(p, T.pOn! + 40).ra).toBeGreaterThan(0);
    expect(p.spans.av?.blocked).toBe(true);
    expect(heartStateAt(p, T.qrsOn - 20).av).toBe(0);
    expect(p.path[0][1]).toBe("his");
    expect(dotAt(p, T.pOn! + 50)).toBeNull();
  });
  it("without a fascicle variant the fascicles follow the trunk", () => {
    const p = heartPlan(T, [], W);
    expect(p.spans.laf).toEqual(p.spans.lbb);
    expect(heartPlan(T, ["clbbb"], W).spans.laf?.blocked).toBe(true);
  });
});
