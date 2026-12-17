/// <reference lib="webworker" />
/**
 * The playground's model reader, off the main thread: loads the light model once (checking its SHA-256 against the
 * bundle), then for each request generates the ECG for the settings and reads it exactly as the server would.
 * ONNX Runtime Web (loaded at run time from /models/ort/) on WASM, one thread (more threads need a cross-origin-isolated page), graph optimisations off as
 * the server runs it (cardiosense_ml/ort_session.py).
 */
import type * as Ort from "onnxruntime-web";
import { generate, type PlayParams } from "./generator";
import { modelWindow, readLogits, type LightBundle } from "./model";
import type { ReaderReply, ReaderRequest } from "./reader-protocol";

declare const self: DedicatedWorkerGlobalScope;

let ort: typeof Ort;
let session: Ort.InferenceSession | null = null;
let bundle: LightBundle | null = null;

const post = (m: ReaderReply) => self.postMessage(m);

async function sha256(buf: ArrayBuffer): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}

async function load(base: string) {
  const t0 = performance.now();
  const b = (await (await fetch(`${base}/models/light/bundle.json`)).json()) as LightBundle;
  const res = await fetch(`${base}/models/light/${b.model.file}`);
  if (!res.ok) throw new Error(`model file: HTTP ${res.status}`);
  const total = Number(res.headers.get("content-length")) || b.model.bytes;
  const reader = res.body?.getReader();
  let buf: ArrayBuffer;
  if (reader) {
    const parts: Uint8Array[] = [];
    let got = 0, lastSent = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      if (got - lastSent > 400_000) { lastSent = got; post({ type: "progress", loaded: got, total }); }
    }
    const all = new Uint8Array(got);
    let o = 0;
    for (const p of parts) { all.set(p, o); o += p.length; }
    buf = all.buffer;
  } else buf = await res.arrayBuffer();
  const sum = await sha256(buf);
  if (sum !== b.model.sha256) throw new Error("The model file does not match its checksum.");
  const fetchedMs = performance.now() - t0;
  // ONNX Runtime Web from this site's own copy (scripts/copy-light-model.mjs), not through the bundler
  ort = (await import(/* webpackIgnore: true */ `${base}/models/ort/ort.wasm.min.mjs`)) as typeof Ort;
  ort.env.wasm.wasmPaths = `${base}/models/ort/`;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  session = await ort.InferenceSession.create(new Uint8Array(buf), { executionProviders: ["wasm"], graphOptimizationLevel: "disabled" });
  bundle = b;
  post({ type: "ready", bundle: b, loadMs: performance.now() - t0, fetchMs: fetchedMs, backend: "wasm" });
}

async function read(id: number, params: PlayParams) {
  if (!session || !bundle) throw new Error("The model is not loaded.");
  const t0 = performance.now();
  const g = generate(params, { fs: 500 });
  const w = modelWindow(g.data, g.fs, bundle.input.fs, bundle.input.max_seconds);
  const out = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", w.data, [1, 12, w.n]) });
  const statements = readLogits(out[session.outputNames[0]].data as Float32Array, bundle);
  post({ type: "reading", id, params, statements, ms: performance.now() - t0 });
}

self.onmessage = (e: MessageEvent<ReaderRequest>) => {
  const m = e.data;
  const fail = (err: unknown, id?: number) => post({ type: "error", id, message: err instanceof Error ? err.message : String(err) });
  if (m.type === "load") load(m.base).catch((err) => fail(err));
  else if (m.type === "read") read(m.id, m.params).catch((err) => fail(err, m.id));
};
