/**
 * "Latest wins" throttling for model reads while a slider moves:
 *   - at most one read in flight (the model runs on one worker; queuing reads would only make them stale);
 *   - a new read starts no sooner than `minGapMs` after the previous one started (250 ms: about 4 a second);
 *   - while one runs, newer requests replace each other: when it finishes, only the newest is read;
 *   - the last request is always read, so the reading shown always belongs to where the slider stopped.
 * Pure logic with injectable time, so it can be tested without a browser.
 */
export interface ThrottleOptions<I, O> {
  minGapMs: number;
  run: (input: I) => Promise<O>;
  onResult: (output: O, input: I) => void;
  onError?: (err: unknown, input: I) => void;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (t: unknown) => void;
}

export interface Throttle<I> {
  request(input: I): void;
  /** True while a read is running or waiting to run. */
  busy(): boolean;
  dispose(): void;
}

export function latestThrottle<I, O>(o: ThrottleOptions<I, O>): Throttle<I> {
  const now = o.now ?? (() => Date.now());
  const setTimer = o.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = o.clearTimer ?? ((t) => clearTimeout(t as ReturnType<typeof setTimeout>));
  let pending: { input: I } | null = null;
  let running = false;
  let lastStart = -Infinity;
  let timer: unknown = null;
  let disposed = false;

  const pump = () => {
    if (disposed || running || !pending) return;
    const wait = lastStart + o.minGapMs - now();
    if (wait > 0) {
      if (timer == null) timer = setTimer(() => { timer = null; pump(); }, wait);
      return;
    }
    const { input } = pending;
    pending = null;
    running = true;
    lastStart = now();
    o.run(input).then(
      (out) => { running = false; if (!disposed) o.onResult(out, input); pump(); },
      (err) => { running = false; if (!disposed) o.onError?.(err, input); pump(); },
    );
  };

  return {
    request(input) { pending = { input }; pump(); },
    busy: () => running || pending != null,
    dispose() { disposed = true; pending = null; if (timer != null) clearTimer(timer); timer = null; },
  };
}
