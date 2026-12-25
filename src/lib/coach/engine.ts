/** The coach's two readers behind one face: workers where the browser has them, the page's own thread where not. */
import type { Reading } from "./checks";
import { onscreen } from "./cut";
import type { ChecksReply, ChecksRequest, ModelReply, ModelRequest } from "./protocol";
import { FrameReader } from "./reader";
import type { CoachBundle, ModelReading } from "./score";

export interface Checker {
  /** Takes over the bitmap. */
  read(im: ImageBitmap, at: number, still?: boolean): Promise<{ reading: Reading; ms: number }>;
  dispose(): void;
}
/** `bytes` is the model file's size, once its bundle has said it. */
export type ModelState = { status: "loading"; bytes?: number } | { status: "ready"; bundle: CoachBundle } | { status: "absent"; reason: string };
export interface Model {
  state: ModelState;
  /** Null when there is no model; takes over the bitmap. */
  read(im: ImageBitmap, at: number): Promise<ModelReading | null>;
  onState(f: (s: ModelState) => void): void;
  dispose(): void;
}

function offscreen2d(): boolean {
  try { return typeof OffscreenCanvas !== "undefined" && !!new OffscreenCanvas(1, 1).getContext("2d"); } catch { return false; }
}

interface Waiting<T> { resolve: (v: T) => void; reject: (e: Error) => void }

export function createChecker(): Checker {
  if (typeof Worker === "undefined" || !offscreen2d()) return mainChecker();
  let w: Worker;
  try { w = new Worker(new URL("./checks.worker.ts", import.meta.url), { type: "module" }); } catch { return mainChecker(); }
  const waiting = new Map<number, Waiting<{ reading: Reading; ms: number }>>();
  let id = 0, backup: Checker | null = null;
  w.onmessage = (e: MessageEvent<ChecksReply>) => {
    const m = e.data, p = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.type === "reading") p?.resolve({ reading: m.reading, ms: m.ms }); else p?.reject(new Error(m.message));
  };
  // the worker's script did not load (a lost connection, an old cache): go on without it
  w.onerror = () => {
    backup = mainChecker();
    waiting.forEach((p) => p.reject(new Error("the checks worker stopped")));
    waiting.clear();
  };
  return {
    read(bitmap, at, still) {
      if (backup) return backup.read(bitmap, at, still);
      return new Promise((resolve, reject) => {
        const k = ++id;
        waiting.set(k, { resolve, reject });
        w.postMessage({ type: "frame", id: k, at, bitmap, still } satisfies ChecksRequest, [bitmap]);
      });
    },
    dispose() { w.terminate(); waiting.forEach((p) => p.reject(new Error("closed"))); waiting.clear(); },
  };
}

export function mainChecker(): Checker {
  const r = new FrameReader(onscreen);
  return {
    async read(im, at, still) {
      const t0 = performance.now();
      try { return { reading: r.read(im, im.width, im.height, at, still), ms: performance.now() - t0 }; } finally { im.close(); }
    },
    dispose() { /* nothing held */ },
  };
}

export function createModel(base: string): Model {
  const listeners: ((s: ModelState) => void)[] = [];
  const model = { state: { status: "loading" } as ModelState };
  const set = (s: ModelState) => { model.state = s; listeners.forEach((f) => f(s)); };
  const waiting = new Map<number, Waiting<ModelReading | null>>();
  const give = () => { waiting.forEach((p) => p.resolve(null)); waiting.clear(); };
  let w: Worker | null = null, id = 0;
  try {
    if (typeof Worker === "undefined" || !offscreen2d()) throw new Error("this browser cannot run the model");
    w = new Worker(new URL("./model.worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<ModelReply>) => {
      const m = e.data;
      if (m.type === "ready") set({ status: "ready", bundle: m.bundle });
      else if (m.type === "fetching") set({ status: "loading", bytes: m.bytes });
      else if (m.type === "absent") { set({ status: "absent", reason: m.reason }); give(); }
      else { const p = waiting.get(m.id); waiting.delete(m.id); p?.resolve(m.type === "reading" ? m.reading : null); }
    };
    w.onerror = () => { set({ status: "absent", reason: "the model worker stopped" }); give(); };
    w.postMessage({ type: "load", base } satisfies ModelRequest);
  } catch (e) {
    model.state = { status: "absent", reason: e instanceof Error ? e.message : String(e) };
  }
  return {
    get state() { return model.state; },
    onState(f) { listeners.push(f); },
    read(bitmap, at) {
      if (!w || model.state.status !== "ready") { bitmap.close(); return Promise.resolve(null); }
      return new Promise((resolve, reject) => {
        const k = ++id;
        waiting.set(k, { resolve, reject });
        w!.postMessage({ type: "frame", id: k, at, bitmap } satisfies ModelRequest, [bitmap]);
      });
    },
    dispose() { w?.terminate(); give(); listeners.length = 0; },
  };
}

// ── pace ─────────────────────────────────────────────────────────

export const FAST_MS = 66, SLOW_MS = 200;

/**
 * How often to check: about 15 times a second, 5 on a device that cannot keep 10 up. `took` is grab to answer.
 * It goes back only when checks become clearly quick again, so the pace does not flap.
 */
export class Pace {
  private recent: number[] = [];
  slow = false;
  add(took: number): void {
    this.recent.push(took);
    if (this.recent.length > 8) this.recent.shift();
    if (this.recent.length < 5) return;
    const mid = [...this.recent].sort((a, b) => a - b)[Math.floor(this.recent.length / 2)];
    if (!this.slow && mid > 100) { this.slow = true; this.recent = []; } else if (this.slow && mid < 55) { this.slow = false; this.recent = []; }
  }
  /** Milliseconds to wait before the next grab, given when the last one started. */
  wait(since: number): number { return Math.max(0, (this.slow ? SLOW_MS : FAST_MS) - since); }
}
