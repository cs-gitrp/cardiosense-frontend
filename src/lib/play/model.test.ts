// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import ref from "./fixtures/python-reference.json";
import { besselI0, calibrate, conformalCalls, limitDenominator, modelWindow, readLogits, resamplePoly, type LightBundle } from "./model";

const ROOT = join(__dirname, "..", "..", "..");
const bundle = JSON.parse(readFileSync(join(ROOT, "public", "models", "light", "bundle.json"), "utf8")) as LightBundle;

/** The same test signal as scripts/play-fixtures.py signal(n, fs, k), in float64 like numpy. */
function signal(n: number, fs: number, k = 0): Float64Array {
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    x[i] = 0.8 * Math.sin(2 * Math.PI * 1.3 * t + k) + 0.3 * Math.sin(2 * Math.PI * 17.0 * t) + 0.05 * Math.sin(2 * Math.PI * 45.0 * t + 0.5 * k);
  }
  x[Math.floor(n / 3)] += 1.5;
  return x;
}

describe("resampling (scipy.signal.resample_poly port)", () => {
  it("Bessel I0 matches known values", () => {
    expect(besselI0(0)).toBe(1);
    expect(besselI0(5)).toBeCloseTo(27.239871823604442, 12);
  });
  it("picks the same up/down as Python's Fraction.limit_denominator", () => {
    expect(limitDenominator(100 / 500)).toEqual([1, 5]);
    expect(limitDenominator(100 / 360)).toEqual([5, 18]);
    expect(limitDenominator(100 / 999.9)).toEqual([1, 10]); // Fraction(100/999.9).limit_denominator(1000) == 1/10
    for (const c of ref.resample) expect(limitDenominator(100 / c.fs)).toEqual([c.up, c.down]);
  });
  it.each(ref.resample.map((c) => [c.fs, c.n, c] as const))("matches scipy at %i Hz, %i samples", (_fs, _n, c) => {
    const y = resamplePoly(signal(c.n, c.fs), c.up, c.down);
    expect(y.length).toBe(c.y.length);
    let worst = 0;
    for (let i = 0; i < y.length; i++) worst = Math.max(worst, Math.abs(y[i] - c.y[i]));
    expect(worst).toBeLessThan(1e-12);
  });
});

describe("model_window", () => {
  it("resamples a 500 Hz ECG to 100 Hz, keeps the first 10 s and casts to float32, as the server does", () => {
    const w = ref.window;
    const leads = Array.from({ length: 12 }, (_, k) => Float32Array.from(signal(w.n, w.fs, k)));
    const got = modelWindow(leads, w.fs);
    expect([got.n, 12]).toEqual(w.shape);
    // float64 sums in a different order can differ in the last bit, which float32 hides except near zero
    let same = 0, all = 0, worst = 0;
    for (const [row, vals] of Object.entries(w.rows)) {
      vals.forEach((v, j) => {
        const a = got.data[j * got.n + Number(row)];
        all++;
        if (a === Math.fround(v)) same++;
        worst = Math.max(worst, Math.abs(a - v));
      });
    }
    expect(worst).toBeLessThan(1e-7);
    expect(same / all).toBeGreaterThan(0.9);
    let s = 0;
    for (let i = 0; i < got.data.length; i++) s += got.data[i];
    expect(s).toBeCloseTo(w.sum, 6);
    expect(got.notes).toEqual(w.notes);
  });
  it("passes 100 Hz through untouched and never pads", () => {
    const leads = Array.from({ length: 12 }, () => new Float32Array(400).fill(0.25));
    const got = modelWindow(leads, 100);
    expect(got.n).toBe(400);
    expect(got.data.every((v) => v === 0.25)).toBe(true);
  });
  it("refuses fewer than 12 leads", () => {
    expect(() => modelWindow([new Float32Array(10)], 100)).toThrow();
  });
});

describe("calibration and calls (conformal.py port)", () => {
  it("the trimmed bundle carries the served model's numbers", () => {
    expect(bundle.name).toBe("ptbxl71-light");
    expect(bundle.statements).toHaveLength(71);
    expect(bundle.model.temperatures).toHaveLength(71);
    expect(bundle.conformal.alpha).toBe("0.1/0.005");
  });
  it("gives Python's calls on every recorded case with the light model's fit", () => {
    ref.conformal.p.forEach((row, i) => expect(conformalCalls(row, bundle.conformal.fit)).toEqual(ref.conformal.calls[i]));
  });
  it("fills empty sets and leaves ties as can't tell, as Python does (made-up fit)", () => {
    const s = ref.conformal_synthetic;
    expect(s.empty_sets).toBeGreaterThan(3);
    s.p.forEach((row, i) => expect(conformalCalls(row, s.fit)).toEqual(s.calls[i]));
  });
  it("calibrates with sigmoid(logit / T)", () => {
    expect(calibrate([0, 2], [1, 2])).toEqual([0.5, 1 / (1 + Math.exp(-1))]);
  });
});

describe("the ONNX model in ONNX Runtime Web (WASM), against onnxruntime in Python", () => {
  it("gives the same logits, probabilities and calls on a fixed input", async () => {
    const ort = await import("onnxruntime-web");
    ort.env.wasm.numThreads = 1;
    const buf = readFileSync(join(ROOT, "public", "models", "light", bundle.model.file));
    const s = await ort.InferenceSession.create(buf, { executionProviders: ["wasm"], graphOptimizationLevel: "disabled" });
    const x = new Float32Array(12 * 1000);
    for (let k = 0; k < 12; k++) {
      const col = signal(1000, 100, k);
      // numpy: (signal * 0.7) in float64, then float32
      for (let i = 0; i < 1000; i++) x[k * 1000 + i] = col[i] * 0.7;
    }
    const out = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", x, [1, 12, 1000]) });
    const logits = out[s.outputNames[0]].data as Float32Array;
    let worstLogit = 0, worstP = 0;
    const r = readLogits(logits, bundle);
    for (let j = 0; j < 71; j++) {
      worstLogit = Math.max(worstLogit, Math.abs(logits[j] - ref.model.logits[j]));
      worstP = Math.max(worstP, Math.abs(r[j].p - ref.model.probabilities[j]));
    }
    expect(worstLogit).toBeLessThan(1e-4);
    expect(worstP).toBeLessThan(1e-5);
    expect(r.map((v) => ({ likely: 1, unlikely: 0, "can't tell": -1 })[v.call])).toEqual(ref.model.calls);
    await s.release();
  }, 60_000);
});

describe("call zones", () => {
  it("agree with the conformal calls across the probability range, for every statement", async () => {
    const { callZones, callFromZones } = await import("./model");
    for (let j = 0; j < 71; j++) {
      const z = callZones(bundle.conformal.fit, j);
      for (let k = 0; k <= 1000; k++) {
        const p = k / 1000;
        if (Math.abs(p - z.lo) < 1e-9 || Math.abs(p - z.hi) < 1e-9) continue; // exactly on an edge
        const row = new Array(71).fill(0);
        row[j] = p;
        const want = ({ 1: "likely", 0: "unlikely", [-1]: "can't tell" } as Record<number, string>)[conformalCalls(row, bundle.conformal.fit)[j]];
        expect(callFromZones(p, z), `${bundle.statements[j].code} p=${p}`).toBe(want);
      }
    }
  });
  it("handle never-ruled-out labels and separated classes (made-up fit)", async () => {
    const { callZones } = await import("./model");
    const fit = { q_pos: [null, 0.3, 0.2], q_neg: [0.4, null, 0.2] };
    expect(callZones(fit, 0)).toEqual({ lo: 0, hi: 0.4 });
    expect(callZones(fit, 1)).toEqual({ lo: 0.5, hi: 1 }); // 0.7 by the fit, but never "unlikely" above one half
    expect(callZones(fit, 2)).toEqual({ lo: 0.5, hi: 0.5 });
  });
});
