import { describe, expect, it } from "vitest";
import { normaliseAttributions } from "./attribution";
import { prepareEcg, type PreparedEcg } from "./data";

function ecgOf(leads: string[], n = 6, missing: string[] = []): PreparedEcg {
  const r = prepareEcg({
    fs: 500,
    leads,
    signal: Array.from({ length: n }, (_, i) => leads.map((l) => (missing.includes(l) ? null : Math.sin(i)))),
  });
  if (!r.ok) throw new Error(r.detail);
  return r.ecg;
}

describe("normaliseAttributions", () => {
  it("scales every lead by the record's largest value", () => {
    const ecg = ecgOf(["I", "II", "V1"]);
    const res = normaliseAttributions(
      [
        { lead: "II", values: [0, 1, 2, 4, 2, 0] },
        { lead: "v1", values: [0, 8, 0, 0, 0, 0] },
      ],
      ecg,
    );
    expect(res.hasSignal).toBe(true);
    expect(res.max).toBe(8);
    expect(Array.from(res.byLead.get(ecg.byStandard.get("II")!)!)).toEqual([0, 0.125, 0.25, 0.5, 0.25, 0]);
    expect(Array.from(res.byLead.get(ecg.byStandard.get("V1")!)!)).toEqual([0, 1, 0, 0, 0, 0]);
    expect(res.byLead.has(ecg.byStandard.get("I")!)).toBe(false);
  });

  it("treats negative, NaN and non-numeric values as zero", () => {
    const ecg = ecgOf(["I"]);
    const res = normaliseAttributions([{ lead: "I", values: [-3, NaN, 2, Infinity, "1" as unknown as number, 1] }], ecg);
    expect(Array.from(res.byLead.get(ecg.leads[0])!)).toEqual([0, 0, 1, 0, 0, 0.5]);
  });

  it("ignores attributions it cannot place, and says why", () => {
    const ecg = ecgOf(["I", "II", "V2"], 6, ["V2"]);
    const res = normaliseAttributions(
      [
        { lead: "V5", values: [1, 1, 1, 1, 1, 1] },
        { lead: "V2", values: [1, 1, 1, 1, 1, 1] },
        { lead: "I", values: [1, 2, 3] },
        { lead: "II", values: [1, 1, 1, 1, 1, 1] },
        { lead: "ii", values: [5, 5, 5, 5, 5, 5] },
      ],
      ecg,
    );
    expect(res.ignored.map((i) => [i.lead, i.reason])).toEqual([
      ["V5", "lead not in this record"],
      ["V2", "lead not recorded"],
      ["I", "expected 6 values, got 3"],
      ["ii", "repeated lead"],
    ]);
    expect(res.byLead.size).toBe(1);
    expect(res.max).toBe(1);
  });

  it("reports no signal when everything is zero or nothing is given", () => {
    const ecg = ecgOf(["I"]);
    expect(normaliseAttributions(undefined, ecg).hasSignal).toBe(false);
    expect(normaliseAttributions([], ecg).hasSignal).toBe(false);
    const zero = normaliseAttributions([{ lead: "I", values: [0, 0, 0, 0, 0, 0] }], ecg);
    expect(zero.hasSignal).toBe(false);
    expect(zero.max).toBe(0);
  });
});
