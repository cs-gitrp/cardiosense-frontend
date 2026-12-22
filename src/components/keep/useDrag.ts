"use client";
/** Pull a sideways scroller by hand with a mouse: it follows the hand, and coasts when let go. Touch and trackpads
 *  already do this themselves, so they are left alone. */
import { useEffect, type RefObject } from "react";

export function useDrag(ref: RefObject<HTMLElement>, still: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let down = false, moved = false, x0 = 0, from = 0, last = 0, at = 0, v = 0, raf = 0;
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const move = (e: PointerEvent) => {
      if (!down) return;
      if (!moved && Math.abs(e.clientX - x0) < 5) return;
      if (!moved) { moved = true; el.dataset.pulled = ""; }
      const dt = Math.max(1, e.timeStamp - at);
      v = v * 0.7 + ((e.clientX - last) / dt) * 0.3;
      last = e.clientX; at = e.timeStamp;
      el.scrollLeft = from - (e.clientX - x0);
    };
    const up = (e: PointerEvent) => {
      if (!down) return;
      down = false;
      delete el.dataset.pulled;
      removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
      if (!moved) return;
      // the click that ends a pull opens nothing
      const eat = (c: Event) => { c.preventDefault(); c.stopPropagation(); };
      addEventListener("click", eat, { capture: true, once: true });
      setTimeout(() => removeEventListener("click", eat, { capture: true }), 0);
      if (still || e.timeStamp - at > 60) return;
      let t = performance.now();
      const coast = (now: number) => {
        const dt = Math.min(40, now - t); t = now;
        const before = el.scrollLeft;
        el.scrollLeft -= v * dt; v *= Math.pow(0.9965, dt);
        raf = Math.abs(v) > 0.02 && el.scrollLeft !== before ? requestAnimationFrame(coast) : 0;
      };
      raf = requestAnimationFrame(coast);
    };
    const start = (e: PointerEvent) => {
      stop();
      if (e.pointerType !== "mouse" || e.button !== 0 || el.scrollWidth <= el.clientWidth) return;
      down = true; moved = false; v = 0; x0 = last = e.clientX; at = e.timeStamp; from = el.scrollLeft;
      addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up);
    };
    const noGhost = (e: Event) => e.preventDefault();   // links must not lift off as drag pictures
    el.addEventListener("pointerdown", start); el.addEventListener("dragstart", noGhost); el.addEventListener("wheel", stop, { passive: true });
    return () => {
      stop();
      el.removeEventListener("pointerdown", start); el.removeEventListener("dragstart", noGhost); el.removeEventListener("wheel", stop);
      removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up);
    };
  }, [ref, still]);
}
