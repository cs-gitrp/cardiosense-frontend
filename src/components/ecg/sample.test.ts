import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { prepareEcg } from "./data";
import { normaliseAttributions } from "./attribution";

// The demo record shipped in public/samples, produced by scripts/make-viewer-sample.mjs.
const doc = JSON.parse(readFileSync(resolve(__dirname, "../../../public/samples/viewer-demo.json"), "utf8"));

describe("synthetic demo sample", () => {
  it("is labelled synthetic and shaped as 10 s of 12 leads at 500 Hz", () => {
    expect(doc.meta.synthetic).toBe(true);
    expect(doc.ecg.fs).toBe(500);
    expect(doc.ecg.leads).toEqual(["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"]);
    expect(doc.ecg.signal).toHaveLength(5000);
    for (const row of doc.ecg.signal) expect(row).toHaveLength(12);
  });

  it("obeys Einthoven and Goldberger exactly", () => {
    let worst = 0;
    for (const [I, II, III, aVR, aVL, aVF] of doc.ecg.signal as number[][]) {
      worst = Math.max(
        worst,
        Math.abs(III - (II - I)),
        Math.abs(aVR + (I + II) / 2),
        Math.abs(aVL - (I - II / 2)),
        Math.abs(aVF - (II - I / 2)),
      );
    }
    expect(worst).toBeLessThan(1e-9);
  });

  it("has believable amplitudes in millivolts", () => {
    const col = (j: number) => (doc.ecg.signal as number[][]).map((r) => r[j]);
    const max = (a: number[]) => Math.max(...a);
    const min = (a: number[]) => Math.min(...a);
    expect(max(col(1))).toBeGreaterThan(0.8); // R in II about 1 mV
    expect(max(col(1))).toBeLessThan(1.6);
    expect(min(col(3))).toBeLessThan(-0.6); // aVR mostly negative
    expect(min(col(6))).toBeLessThan(-0.6); // deep S in V1
    expect(max(col(9))).toBeGreaterThan(1.1); // tall R in V4
  });

  it("loads cleanly in the viewer, with attributions that line up", () => {
    const r = prepareEcg(doc.ecg);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.ecg.leads.every((l) => l.status === "ok")).toBe(true);
    const a = normaliseAttributions(doc.attributions, r.ecg);
    expect(a.ignored).toEqual([]);
    expect(a.byLead.size).toBe(4);
    expect(a.hasSignal).toBe(true);
  });
});
