import { describe, expect, it } from "vitest";
import { latestThrottle } from "./throttle";

/** A fake clock and timers, and a model whose reads finish when the test says so. */
function rig(minGapMs = 250) {
  let t = 0;
  const timers: { at: number; fn: () => void }[] = [];
  const started: number[] = [];
  const results: number[] = [];
  const finishers: (() => void)[] = [];
  const th = latestThrottle<number, number>({
    minGapMs,
    run: (x) => { started.push(x); return new Promise((res) => finishers.push(() => res(x * 10))); },
    onResult: (y) => results.push(y),
    now: () => t,
    setTimer: (fn, ms) => { const r = { at: t + ms, fn }; timers.push(r); return r; },
    clearTimer: (r) => { const i = timers.indexOf(r as never); if (i >= 0) timers.splice(i, 1); },
  });
  const flush = () => new Promise((r) => setTimeout(r, 0));
  return {
    th, started, results,
    async advance(ms: number) {
      t += ms;
      for (const r of timers.filter((x) => x.at <= t)) { timers.splice(timers.indexOf(r), 1); r.fn(); }
      await flush();
    },
    async finish() { finishers.shift()?.(); await flush(); },
  };
}

describe("latest-wins throttle", () => {
  it("reads the first request at once", async () => {
    const r = rig();
    r.th.request(1);
    expect(r.started).toEqual([1]);
    await r.finish();
    expect(r.results).toEqual([10]);
  });

  it("never runs two reads at once, and drops stale requests for the newest", async () => {
    const r = rig();
    r.th.request(1);
    r.th.request(2);
    r.th.request(3);
    expect(r.started).toEqual([1]);
    await r.advance(300);
    expect(r.started).toEqual([1]); // still running
    await r.finish();
    expect(r.started).toEqual([1, 3]);
    await r.finish();
    expect(r.results).toEqual([10, 30]);
    expect(r.th.busy()).toBe(false);
  });

  it("keeps about 4 reads a second while dragging, however fast the slider moves", async () => {
    const r = rig(250);
    // 2 s of dragging at 60 events a second, each read taking 40 ms
    for (let i = 0; i < 120; i++) {
      r.th.request(i);
      await r.advance(1000 / 60);
      if (i % 3 === 2) await r.finish();
    }
    for (let k = 0; k < 5; k++) { await r.advance(250); await r.finish(); }
    expect(r.started.length).toBeGreaterThanOrEqual(7);
    expect(r.started.length).toBeLessThanOrEqual(10);
    expect(r.started.at(-1)).toBe(119); // the final position is always read
  });

  it("waits out the gap after a quick read", async () => {
    const r = rig(250);
    r.th.request(1);
    await r.finish();
    r.th.request(2);
    expect(r.started).toEqual([1]);
    await r.advance(249);
    expect(r.started).toEqual([1]);
    await r.advance(1);
    expect(r.started).toEqual([1, 2]);
  });

  it("stops after dispose", async () => {
    const r = rig();
    r.th.request(1);
    r.th.dispose();
    await r.finish();
    expect(r.results).toEqual([]);
  });
});
