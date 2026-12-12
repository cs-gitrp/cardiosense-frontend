import { describe, expect, it } from "vitest";
import { DATA_LIMITS, emptyPanelText, prepareEcg, sampleAt, stripSlots, type PreparedEcg } from "./data";
import { STANDARD_LEADS } from "./leads";
import { describeRecord, leadGaps } from "./summary";

const sine = (i: number) => Math.sin(i / 10);
function record(n: number, leads: string[], value: (i: number, j: number) => number | null = (i) => sine(i)) {
  return {
    fs: 500,
    leads,
    signal: Array.from({ length: n }, (_, i) => leads.map((_, j) => value(i, j))),
  };
}
const ok = (data: unknown): PreparedEcg => {
  const r = prepareEcg(data);
  if (!r.ok) throw new Error(`expected ok, got ${r.title}: ${r.detail}`);
  return r.ecg;
};

describe("prepareEcg: invalid and empty input", () => {
  it.each([
    [null, "No ECG to show"],
    [undefined, "No ECG to show"],
    ["text", "No ECG to show"],
    [{ fs: 0, leads: ["I"], signal: [[1]] }, "can't be shown"],
    [{ fs: -500, leads: ["I"], signal: [[1]] }, "can't be shown"],
    [{ fs: NaN, leads: ["I"], signal: [[1]] }, "can't be shown"],
    [{ fs: "500", leads: ["I"], signal: [[1]] }, "can't be shown"],
    [{ fs: 500, leads: [], signal: [[1]] }, "can't be shown"],
    [{ fs: 500, leads: "I", signal: [[1]] }, "can't be shown"],
    [{ fs: 500, leads: ["I"], signal: "x" }, "can't be shown"],
    [{ fs: 500, leads: ["I"], signal: [] }, "No ECG to show"],
    [{ fs: 500, leads: ["I"], signal: [1, 2, 3] }, "can't be shown"],
  ])("rejects %j with a clear message", (data, title) => {
    const r = prepareEcg(data);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.title).toContain(title);
      expect(r.detail.length).toBeGreaterThan(10);
    }
  });

  it("refuses records too large to hold", () => {
    const n = Math.floor(DATA_LIMITS.maxValues / 12) + 1;
    const r = prepareEcg({ fs: 500, leads: [...STANDARD_LEADS], signal: new Array<number[]>(n) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.title).toMatch(/too long/);
  });

  it("refuses a one-sample record and a transposed [lead][time] signal", () => {
    const one = prepareEcg({ fs: 500, leads: ["I", "II"], signal: [[0.1, 0.2]] });
    expect(one.ok).toBe(false);
    if (!one.ok) expect(one.detail).toMatch(/only one sample/);
    const transposed = prepareEcg({
      fs: 500,
      leads: ["I", "II"],
      signal: [Array.from({ length: 5000 }, (_, i) => Math.sin(i)), Array.from({ length: 5000 }, (_, i) => Math.cos(i))],
    });
    expect(transposed.ok).toBe(false);
    if (!transposed.ok) expect(transposed.detail).toMatch(/transposed/);
  });

  it("says so when every lead is empty or flat", () => {
    const r = prepareEcg(record(100, ["I", "II"], (_, j) => (j === 0 ? null : 0)));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.detail).toMatch(/empty or a flat line/);
  });
});

describe("prepareEcg: missing data", () => {
  it("marks leads with no samples as missing and constant leads as flat", () => {
    const ecg = ok(record(500, ["I", "II", "V1", "V2"], (i, j) => (j === 2 ? null : j === 3 ? 0 : sine(i))));
    const byLabel = Object.fromEntries(ecg.leads.map((l) => [l.label, l.status]));
    expect(byLabel).toEqual({ I: "ok", II: "ok", V1: "missing", V2: "flat" });
    expect(ecg.absent).toEqual(["III", "aVR", "aVL", "aVF", "V3", "V4", "V5", "V6"]);
  });

  it("a lead with a single present sample counts as not recorded (one point is not a line)", () => {
    const ecg = ok(record(100, ["I", "II"], (i, j) => (j === 1 ? (i === 50 ? 0.3 : null) : sine(i))));
    expect(ecg.byStandard.get("II")?.status).toBe("missing");
  });

  it("treats null, NaN, Infinity and non-numbers as missing samples", () => {
    const vals = [0.1, null, NaN, Infinity, "0.2", 0.3, undefined];
    const ecg = ok({ fs: 250, leads: ["II"], signal: vals.map((v) => [v]) });
    const l = ecg.leads[0];
    expect(Array.from(l.values).map((v) => (Number.isNaN(v) ? null : Math.round(v * 10) / 10))).toEqual([
      0.1, null, null, null, null, 0.3, null,
    ]);
    expect(l.recordedFraction).toBeCloseTo(2 / 7, 9);
    expect(sampleAt(l, 1)).toBeNull();
    expect(sampleAt(l, 5)).toBeCloseTo(0.3, 6);
    expect(sampleAt(l, -1)).toBeNull();
    expect(sampleAt(l, 99)).toBeNull();
  });

  it("tolerates short and malformed rows", () => {
    const data = { fs: 500, leads: ["I", "II"], signal: [[0.1, 0.2], [0.3], "bad", [0.4, 0.5]] };
    const ecg = ok(data);
    expect(ecg.n).toBe(4);
    expect(Number.isNaN(ecg.leads[1].values[1])).toBe(true);
    expect(Number.isNaN(ecg.leads[0].values[2])).toBe(true);
    expect(ecg.notes.join(" ")).toMatch(/1 malformed sample row/);
  });

  it("matches leads by name in any order", () => {
    const ecg = ok(record(50, ["V2", "ii", "AVR"], (i, j) => j * 10 + sine(i)));
    expect(ecg.leads.map((l) => l.label)).toEqual(["II", "aVR", "V2"]);
    expect(ecg.byStandard.get("V2")?.values[0]).toBeCloseTo(0, 6);
    expect(ecg.byStandard.get("II")?.values[0]).toBeCloseTo(10, 6);
    expect(ecg.byStandard.get("aVR")?.values[0]).toBeCloseTo(20, 6);
  });

  it("records duration from fs", () => {
    const ecg = ok(record(1250, ["I", "II"]));
    expect(ecg.duration).toBe(2.5);
  });
});

describe("layout slots and panel text", () => {
  it("12x1 lists all twelve standard slots, missing ones included, then extras", () => {
    const ecg = ok(record(100, ["V1", "I", "MLII"]));
    const slots = stripSlots(ecg);
    expect(slots.map((s) => s.label)).toEqual([...STANDARD_LEADS, "MLII"]);
    expect(slots.filter((s) => s.lead === null).map((s) => s.label)).toEqual(
      STANDARD_LEADS.filter((s) => s !== "I" && s !== "V1"),
    );
  });

  it("a record without standard names lists only its own leads", () => {
    const ecg = ok(record(100, ["ch1", "ch2"]));
    expect(stripSlots(ecg).map((s) => s.label)).toEqual(["ch1", "ch2"]);
  });

  it("panels without a trace say why instead of drawing a flat line", () => {
    const ecg = ok(record(100, ["I", "II", "V1"], (i, j) => (j === 1 ? 0.5 : j === 2 ? null : sine(i))));
    expect(emptyPanelText({ label: "V6", lead: null })).toBe("not recorded");
    expect(emptyPanelText({ label: "V1", lead: ecg.byStandard.get("V1")! })).toBe("not recorded");
    expect(emptyPanelText({ label: "II", lead: ecg.byStandard.get("II")! })).toMatch(/flat signal/);
    expect(emptyPanelText({ label: "I", lead: ecg.byStandard.get("I")! })).toBe("");
  });

  it("the accessible summary names what is missing", () => {
    const ecg = ok(record(5000, [...STANDARD_LEADS], (i, j) => (j >= 9 ? null : j === 4 ? 0 : sine(i))));
    expect(leadGaps(ecg)).toEqual({ notRecorded: ["V4", "V5", "V6"], flat: ["aVL"] });
    const text = describeRecord({ ecg, title: "Test ECG", layout: "3x4", speed: 25, gain: 10 });
    expect(text).toContain("Test ECG.");
    expect(text).toContain("10.0 s at 500 Hz");
    expect(text).toContain("8 of 12 standard leads recorded");
    expect(text).toContain("Not recorded: V4, V5 and V6.");
    expect(text).toContain("Flat signal, likely not recorded: aVL.");
    expect(text).toContain("25 millimetres per second, 10 millimetres per millivolt");
  });
});
