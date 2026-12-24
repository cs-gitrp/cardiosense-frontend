/// <reference lib="webworker" />
/**
 * The learned coach, off the main thread: downloads the model once from this site, checks its SHA-256 against the
 * bundle, then reads the frames it is given. ONNX Runtime Web from /models/ort/ (never a CDN), WASM, one thread.
 */
import type * as Ort from "onnxruntime-web";
import { Cutter, offscreen } from "./cut";
import { fromInput } from "./frames";
import type { Quad } from "./image";
import type { ModelReply, ModelRequest } from "./protocol";
import { readOutputs, type CoachBundle } from "./score";

declare const self: DedicatedWorkerGlobalScope;

let ort: typeof Ort, session: Ort.InferenceSession | null = null, bundle: CoachBundle | null = null;
const cutter = new Cutter(offscreen);
const post = (m: ModelReply) => self.postMessage(m);

async function load(base: string) {
  const t0 = performance.now();
  const res = await fetch(`${base}/models/coach/bundle.json`);
  if (!res.ok) return post({ type: "absent", reason: "no model on this site" });
  const b = (await res.json()) as CoachBundle;
  post({ type: "fetching", bytes: b.model.bytes });
  const file = await fetch(`${base}/models/coach/${b.model.file}`);
  if (!file.ok) return post({ type: "absent", reason: `model file: HTTP ${file.status}` });
  const buf = await file.arrayBuffer();
  const sum = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", buf)), (x) => x.toString(16).padStart(2, "0")).join("");
  if (sum !== b.model.sha256) return post({ type: "absent", reason: "the model file does not match its checksum" });
  ort = (await import(/* webpackIgnore: true */ `${base}/models/ort/ort.wasm.min.mjs`)) as typeof Ort;
  ort.env.wasm.wasmPaths = `${base}/models/ort/`;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  session = await ort.InferenceSession.create(new Uint8Array(buf), { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
  bundle = b;
  post({ type: "ready", bundle: b, loadMs: performance.now() - t0 });
}

async function read(id: number, at: number, im: ImageBitmap) {
  const t0 = performance.now(), w = im.width, h = im.height;
  try {
    if (!session || !bundle) throw new Error("the model is not loaded");
    const feeds: Record<string, Ort.Tensor> = { frame: new ort.Tensor("float32", cutter.frame(im, w, h), [1, 3, 320, 320]) };
    if (bundle.inputs.includes("detail")) feeds.detail = new ort.Tensor("float32", cutter.detail(im, w, h), [1, 1, 192, 288]);
    const o = await session.run(feeds);
    const v = (k: string) => o[k].data as Float32Array;
    const { quad, ...r } = readOutputs({ layout: v("layout"), turn: v("turn"), quad: v("quad"), snr: v("snr") }, bundle);
    post({ type: "reading", id, reading: { ...r, at, block: quad.map((p) => fromInput(p, w, h)) as Quad, ms: performance.now() - t0 } });
  } finally {
    im.close();
  }
}

self.onmessage = (e: MessageEvent<ModelRequest>) => {
  const m = e.data, text = (err: unknown) => (err instanceof Error ? err.message : String(err));
  if (m.type === "load") load(m.base).catch((err) => post({ type: "absent", reason: text(err) }));
  else read(m.id, m.at, m.bitmap).catch((err) => post({ type: "error", id: m.id, message: text(err) }));
};
