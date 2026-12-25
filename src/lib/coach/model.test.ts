// @vitest-environment node
/**
 * The coach model as the browser runs it (ONNX Runtime Web, WASM) against the backend's own outputs for five sample
 * frames (ml/registry/camera-coach-v1/fixtures), and the page score this site computes from them against the one the
 * pre-registered test used (net.page_score). The PNGs are the model's inputs exactly: frame [3, 320, 320], detail
 * [1, 192, 288], 0 to 1.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { readOutputs, type CoachBundle } from "./score";

const ROOT = join(__dirname, "..", "..", "..");
const FIX = join(__dirname, "fixtures", "model");
const bundle = JSON.parse(readFileSync(join(ROOT, "public", "models", "coach", "bundle.json"), "utf8")) as CoachBundle;
interface Expected { key: string; layout: number[]; turn: number[]; quad: number[]; snr: number[]; page_score: number }
const expected = JSON.parse(readFileSync(join(FIX, "outputs.json"), "utf8")) as Expected[];

/** An 8-bit, non-interlaced PNG (grey or RGB) as channel planes, 0 to 1. */
function png(file: string): { w: number; h: number; planes: Float32Array } {
  const b = readFileSync(file);
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20), depth = b[24], color = b[25];
  if (depth !== 8 || b[28] !== 0 || (color !== 0 && color !== 2)) throw new Error(`${file}: unsupported PNG`);
  const ch = color === 2 ? 3 : 1, idat: Buffer[] = [];
  for (let o = 8; o < b.length;) {
    const n = b.readUInt32BE(o), type = b.toString("latin1", o + 4, o + 8);
    if (type === "IDAT") idat.push(b.subarray(o + 8, o + 8 + n));
    o += 12 + n;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = w * ch, px = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, row = y * stride, up = row - stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? px[row + x - ch] : 0, u = y ? px[up + x] : 0, c = x >= ch && y ? px[up + x - ch] : 0;
      const p = a + u - c, pa = Math.abs(p - a), pb = Math.abs(p - u), pc = Math.abs(p - c);
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? u : f === 3 ? (a + u) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? u : c;
      px[row + x] = (raw[src + x] + pred) & 255;
    }
  }
  const n = w * h, planes = new Float32Array(ch * n);
  for (let i = 0; i < n; i++) for (let k = 0; k < ch; k++) planes[k * n + i] = px[i * ch + k] / 255;
  return { w, h, planes };
}

const worst = (a: ArrayLike<number>, b: ArrayLike<number>) => { let m = 0; for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };

describe("the camera coach model", () => {
  it("is the float model whose layout did not pass, as the backend's card says", () => {
    expect([bundle.model.int8, bundle.score_ships, bundle.layout_ships, bundle.threshold_db]).toEqual([false, true, false, 7.1]);
    expect(bundle.layouts).toEqual(["3x4", "6x2", "12x1", "6x1_limb", "6x1_chest", "none"]);
  });

  it("is the model the sample outputs came from (backend code 4d331ab); a new bundle needs new fixtures", () => {
    expect((bundle as CoachBundle & { code?: string }).code).toBe("4d331ab");
  });

  it.each(expected.map((e) => [e.key, e] as const))("this site's page score is the one the test measured (%s)", (_k, e) => {
    expect(readOutputs(e, bundle).pageDb).toBeCloseTo(e.page_score, 5);
  });

  it("gives the backend's outputs on its sample frames, in ONNX Runtime Web", async () => {
    const ort = await import("onnxruntime-web");
    ort.env.wasm.numThreads = 1;
    const s = await ort.InferenceSession.create(readFileSync(join(ROOT, "public", "models", "coach", bundle.model.file)), { executionProviders: ["wasm"] });
    for (let i = 0; i < expected.length; i++) {
      const e = expected[i];
      const frame = png(join(FIX, `${i}_frame.png`)), detail = png(join(FIX, `${i}_detail.png`));
      expect([frame.w, frame.h, detail.w, detail.h]).toEqual([320, 320, 288, 192]);
      const o = await s.run({ frame: new ort.Tensor("float32", frame.planes, [1, 3, 320, 320]), detail: new ort.Tensor("float32", detail.planes, [1, 1, 192, 288]) });
      const v = (k: string) => o[k].data as Float32Array;
      expect(worst(v("layout"), e.layout), `${e.key} layout`).toBeLessThan(1e-3);
      expect(worst(v("turn"), e.turn), `${e.key} turn`).toBeLessThan(1e-3);
      expect(worst(v("quad"), e.quad), `${e.key} quad`).toBeLessThan(1e-4);
      expect(worst(v("snr"), e.snr), `${e.key} snr`).toBeLessThan(1e-3);
      expect(readOutputs({ layout: v("layout"), turn: v("turn"), quad: v("quad"), snr: v("snr") }, bundle).pageDb).toBeCloseTo(e.page_score, 3);
    }
    await s.release();
  }, 120_000);
});
