"use client";
import { useEffect, useRef } from "react";
import { createWordmark } from "@/components/home/wordmark";

const RR = 60000 / 64.8;   // the demo recording's own rhythm (PTB-XL 57)

/** The footer's name as a small cast of characters, the same one as on the home page. It runs only while on screen. */
export function Wordmark() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const w = createWordmark(el, { reduced });
    let raf = 0, last = 0, beat = 0, live = true;
    const tick = (now: number) => {
      const r = el.getBoundingClientRect();
      const inView = Math.min(1, Math.max(0, (innerHeight - r.top) / Math.max(1, r.height)));
      if (now - beat > RR) { beat = now; w.beat(now); }
      w.update(now, Math.min(0.034, (now - last) / 1000 || 0.016), inView);
      last = now;
      raf = requestAnimationFrame(tick);
    };
    const start = () => { if (!raf && live) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const fit = () => { w.fit(); w.update(performance.now(), 0.016, 0); };
    fit();
    void document.fonts?.ready.then(() => { if (live) fit(); });
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fit);
    ro?.observe(el);
    const io = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([e]) => {
      if (e.isIntersecting) start(); else { stop(); w.update(performance.now(), 0.016, 0); }
    }, { rootMargin: "60px" });
    io?.observe(el);
    return () => { live = false; stop(); ro?.disconnect(); io?.disconnect(); el.innerHTML = ""; };
  }, []);
  return <div className="wm" ref={ref} />;
}
