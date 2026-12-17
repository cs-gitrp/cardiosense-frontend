/** One shared clock for the typical beat: the strip, the living heart and the loop all follow it. Times are ms from R. */
export interface BeatClock {
  start: number;
  end: number;
  get(): number;
  set(ms: number): void;
  subscribe(fn: (ms: number) => void): () => void;
}

export function createBeatClock(start: number, end: number, initial = start): BeatClock {
  let t = initial;
  const subs = new Set<(ms: number) => void>();
  return {
    start,
    end,
    get: () => t,
    set(ms) {
      const v = Math.min(end, Math.max(start, ms));
      if (v === t) return;
      t = v;
      subs.forEach((f) => f(t));
    },
    subscribe(fn) {
      subs.add(fn);
      return () => { subs.delete(fn); };
    },
  };
}

/** Advance a time by real elapsed ms at a speed, wrapping inside [start, end). */
export function advance(ms: number, elapsed: number, speed: number, start: number, end: number): number {
  const span = end - start;
  if (span <= 0) return start;
  return start + ((((ms - start + elapsed * speed) % span) + span) % span);
}
