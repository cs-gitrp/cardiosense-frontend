"use client";
/**
 * The model reader for the playground: a Web Worker (loaded only on this page) that downloads and checks the light
 * model once, then reads the settings it is given, latest wins, at most about 4 reads a second (lib/play/throttle).
 * The page never waits on it: the sliders and the trace run on the main thread, the model in the worker.
 *
 * Timings are left as performance marks for the browser check: "cs-play-ready" (detail: load times) and
 * "cs-play-reading" (detail: the settings, the probabilities and how long the read took).
 */
import { useEffect, useRef, useState } from "react";
import type { PlayParams } from "@/lib/play/generator";
import type { LightBundle, StatementReading } from "@/lib/play/model";
import type { ReaderReply, ReaderRequest } from "@/lib/play/reader-protocol";
import { latestThrottle, type Throttle } from "@/lib/play/throttle";

export interface WorkerLike {
  postMessage(m: ReaderRequest): void;
  addEventListener(type: "message", fn: (e: MessageEvent<ReaderReply>) => void): void;
  terminate(): void;
}

export type LoadState =
  | { status: "loading"; loaded: number; total: number }
  | { status: "ready"; bundle: LightBundle; loadMs: number }
  | { status: "error"; message: string };

export interface Reading { params: PlayParams; statements: StatementReading[]; ms: number }

export const MIN_GAP_MS = 250;

function defaultWorker(): WorkerLike {
  return new Worker(new URL("../../lib/play/reader.worker.ts", import.meta.url), { type: "module" }) as unknown as WorkerLike;
}

function mark(name: string, detail: unknown) {
  try {
    performance.clearMarks?.(name);
    performance.mark?.(name, { detail });
  } catch { /* marks are only for measuring */ }
}

export function useModelReader(params: PlayParams, createWorker: () => WorkerLike = defaultWorker) {
  const [load, setLoad] = useState<LoadState>({ status: "loading", loaded: 0, total: 0 });
  const [reading, setReading] = useState<Reading | null>(null);
  const [busy, setBusy] = useState(false);
  const throttle = useRef<Throttle<PlayParams> | null>(null);

  useEffect(() => {
    let worker: WorkerLike;
    try {
      if (typeof Worker === "undefined" && createWorker === defaultWorker) throw new Error("no Web Workers");
      worker = createWorker();
    } catch (e) {
      setLoad({ status: "error", message: e instanceof Error ? e.message : String(e) });
      return;
    }
    let nextId = 1;
    const waiting = new Map<number, { resolve: (r: Reading) => void; reject: (e: Error) => void }>();
    const t0 = performance.now();
    worker.addEventListener("message", (e) => {
      const m = e.data;
      if (m.type === "progress") setLoad({ status: "loading", loaded: m.loaded, total: m.total });
      else if (m.type === "ready") {
        mark("cs-play-ready", { loadMs: m.loadMs, fetchMs: m.fetchMs, sincePageMs: performance.now(), sinceMountMs: performance.now() - t0, backend: m.backend });
        setLoad({ status: "ready", bundle: m.bundle, loadMs: m.loadMs }); // the effect below asks for the first read
      } else if (m.type === "reading") {
        waiting.get(m.id)?.resolve({ params: m.params, statements: m.statements, ms: m.ms });
        waiting.delete(m.id);
      } else if (m.type === "error") {
        if (m.id != null) { waiting.get(m.id)?.reject(new Error(m.message)); waiting.delete(m.id); }
        else setLoad({ status: "error", message: m.message });
      }
    });
    throttle.current = latestThrottle<PlayParams, Reading>({
      minGapMs: MIN_GAP_MS,
      run: (p) => new Promise<Reading>((resolve, reject) => {
        const id = nextId++;
        waiting.set(id, { resolve, reject });
        setBusy(true);
        worker.postMessage({ type: "read", id, params: p });
      }),
      onResult: (r) => {
        mark("cs-play-reading", { params: r.params, p: r.statements.map((s) => s.p), ms: r.ms, at: performance.now() });
        setReading(r);
        setBusy(throttle.current?.busy() ?? false);
      },
      onError: () => setBusy(throttle.current?.busy() ?? false),
    });
    worker.postMessage({ type: "load", base: window.location.origin });
    return () => {
      throttle.current?.dispose();
      throttle.current = null;
      worker.terminate();
    };
  }, [createWorker]);

  useEffect(() => {
    if (load.status === "ready") {
      throttle.current?.request(params);
      setBusy(true);
    }
  }, [params, load.status]);

  return { load, reading, busy };
}
