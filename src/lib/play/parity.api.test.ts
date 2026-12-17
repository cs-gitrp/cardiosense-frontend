// @vitest-environment node
/**
 * Parity with the running API: the in-browser reading path (modelWindow -> ONNX Runtime Web -> sigmoid(logit / T) ->
 * conformal calls) against POST /v1/ecg/analyze on the same generated ECGs.
 *
 *   PLAY_API=http://localhost:8100 npx vitest run --configLoader runner src/lib/play/parity.api.test.ts
 *
 * Skipped without PLAY_API. The API sends a full 10 s 12-lead ECG to its large combined model, so each signal is
 * posted as 9.99 s (4995 samples at 500 Hz): the combined model needs exactly 10 s, so the API's registry hands it to
 * the light model this page runs (the response names the model, and the test checks it). Writes the numbers to
 * fixtures/api-parity.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULTS, generate, toCsv, type PlayParams } from "./generator";
import { modelWindow, readLogits, type LightBundle } from "./model";
import { PRESETS } from "./presets";

const API = process.env.PLAY_API;
const ROOT = join(__dirname, "..", "..", "..");
const N = 4995;

const SIGNALS: [string, PlayParams][] = [
  ...Object.entries(PRESETS).map(([k, v]) => [k, v.params] as [string, PlayParams]),
  ["leftBundle", { ...DEFAULTS, qrs: 150, bundle: "left" }],
  ["earlyBeats", { ...DEFAULTS, rhythm: "early" }],
  ["fastLeftAxisStDown", { ...DEFAULTS, hr: 115, axis: -45, st: -0.15 }],
];

describe.skipIf(!API)("in-browser reading = API reading", () => {
  it("matches the server within 1e-4 on every probability, with the same calls", async () => {
    const bundle = JSON.parse(readFileSync(join(ROOT, "public", "models", "light", "bundle.json"), "utf8")) as LightBundle;
    const ort = await import("onnxruntime-web");
    ort.env.wasm.numThreads = 1;
    const s = await ort.InferenceSession.create(readFileSync(join(ROOT, "public", "models", "light", bundle.model.file)), {
      executionProviders: ["wasm"], graphOptimizationLevel: "disabled",
    });
    const rows = [];
    for (const [name, p] of SIGNALS) {
      const g = generate(p, { fs: 500 });
      const w = modelWindow(g.data.map((c) => c.subarray(0, N)), g.fs);
      const out = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", w.data, [1, 12, w.n]) });
      const mine = readLogits(out[s.outputNames[0]].data as Float32Array, bundle);

      const form = new FormData();
      form.append("files", new Blob([toCsv(g, N)], { type: "text/csv" }), `${name}.csv`);
      form.append("fs", "500");
      form.append("units", "mV");
      const res = await fetch(`${API}/v1/ecg/analyze`, { method: "POST", body: form });
      expect(res.status, name).toBe(200);
      const a = await res.json();
      const d = a.diagnosis;
      expect(d.model, name).toEqual({ name: bundle.name, version: bundle.version });
      const server = new Map<string, { probability: number; call: string }>(d.statements.map((x: { code: string }) => [x.code, x]));
      let worst = 0, sameCalls = 0;
      for (const m of mine) {
        const t = server.get(m.code)!;
        worst = Math.max(worst, Math.abs(m.p - t.probability));
        if (t.call === m.call) sameCalls++;
      }
      const meas = a.measurements ?? {};
      rows.push({
        signal: name, params: p, server_model: `${d.model.name} ${d.model.version}`, status: d.status,
        max_abs_probability_diff: worst, same_calls: sameCalls, statements: mine.length,
        server_measured: { pr_ms: meas.pr_ms ?? null, qrs_ms: meas.qrs_ms ?? null, qt_ms: meas.qt_ms ?? null, heart_rate_bpm: meas.heart_rate_bpm ?? null, qrs_axis_deg: meas.qrs_axis_deg ?? null },
        top: [...mine].sort((x, y) => y.p - x.p).slice(0, 4).map((x) => `${x.code} ${x.p.toFixed(3)} ${x.call}`),
      });
    }
    await s.release();
    const worst = Math.max(...rows.map((r) => r.max_abs_probability_diff));
    writeFileSync(join(__dirname, "fixtures", "api-parity.json"), JSON.stringify({
      made_by: "src/lib/play/parity.api.test.ts", api: API, samples_posted: N, fs: 500,
      signals: rows.length, max_abs_probability_diff: worst, rows,
    }, null, 1) + "\n");
    console.log(`parity over ${rows.length} signals: max |p_browser - p_server| = ${worst.toExponential(2)}`);
    for (const r of rows) {
      expect(r.max_abs_probability_diff, r.signal).toBeLessThan(1e-4);
      expect(r.same_calls, r.signal).toBe(71);
    }
  }, 180_000);
});

/**
 * The presets read in Node (same ONNX Runtime Web build, full 10 s at 500 Hz, as the page reads them), kept as a
 * fixture so the browser check can compare what the page computes with what Node computes (and Node = API, above).
 * PLAY_WRITE=1 rewrites it; otherwise the test checks the fixture still holds.
 */
describe("preset readings fixture (for the browser check)", () => {
  it("Node reads every preset the same as the stored fixture", async () => {
    const path = join(__dirname, "fixtures", "preset-readings.json");
    const bundle = JSON.parse(readFileSync(join(ROOT, "public", "models", "light", "bundle.json"), "utf8")) as LightBundle;
    const ort = await import("onnxruntime-web");
    ort.env.wasm.numThreads = 1;
    const s = await ort.InferenceSession.create(readFileSync(join(ROOT, "public", "models", "light", bundle.model.file)), {
      executionProviders: ["wasm"], graphOptimizationLevel: "disabled",
    });
    const out: Record<string, { params: PlayParams; p: number[]; calls: string[] }> = {};
    for (const [name, v] of Object.entries(PRESETS)) {
      const g = generate(v.params, { fs: 500 });
      const w = modelWindow(g.data, g.fs);
      const o = await s.run({ [s.inputNames[0]]: new ort.Tensor("float32", w.data, [1, 12, w.n]) });
      const r = readLogits(o[s.outputNames[0]].data as Float32Array, bundle);
      out[name] = { params: v.params, p: r.map((x) => x.p), calls: r.map((x) => x.call) };
    }
    await s.release();
    if (process.env.PLAY_WRITE) writeFileSync(path, JSON.stringify({ made_by: "src/lib/play/parity.api.test.ts", presets: out }) + "\n");
    const stored = JSON.parse(readFileSync(path, "utf8")).presets as typeof out;
    for (const [name, v] of Object.entries(out)) {
      v.p.forEach((p, j) => expect(Math.abs(p - stored[name].p[j]), `${name} ${j}`).toBeLessThan(1e-6));
      expect(v.calls, name).toEqual(stored[name].calls);
    }
  }, 120_000);
});
