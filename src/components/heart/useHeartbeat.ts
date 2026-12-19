"use client";
import { useEffect, type RefObject } from "react";
import type { BeatClock } from "@/components/see/clock";

/** Runs a beat clock at the recording's own pace: one typical beat, then rest until the next is due. Only while `el` is
 *  on screen; `onBeat` fires on each R peak. */
export function useHeartbeat(clock: BeatClock | null, rrMs: number, playing: boolean, el: RefObject<Element>, onBeat?: () => void) {
  useEffect(() => {
    if (!clock || !playing) return;
    const period = Math.max(250, rrMs);   // a fast heart starts its next beat before the typical beat's window ends
    let raf = 0, last = performance.now(), p = clock.get() - clock.start, seen = true;
    const tick = (now: number) => {
      raf = 0;
      const was = p + clock.start;
      p += Math.min(80, now - last); last = now;
      if (was < 0 && p + clock.start >= 0) onBeat?.();
      if (p >= period) p -= period;
      clock.set(Math.min(clock.end, clock.start + p));
      if (seen) raf = requestAnimationFrame(tick);
    };
    const go = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    const io = typeof IntersectionObserver === "undefined" || !el.current ? null : new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) go(); });
    if (io) io.observe(el.current!); else go();
    return () => { cancelAnimationFrame(raf); io?.disconnect(); };
  }, [clock, rrMs, playing, el, onBeat]);
}
