"use client";
import { useEffect } from "react";

const HANDS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/** A link to one part of a long page (#extra-beats) lands on that part and stays on it while the parts above are still
 *  arriving and pushing it down. It lets go the moment the person scrolls, taps or types, and after `ms` in any case. */
export function useLanding(ms = 15_000) {
  useEffect(() => {
    let id = "";
    try { id = decodeURIComponent(window.location.hash.slice(1)); } catch { return; }
    if (!id || typeof ResizeObserver === "undefined") return;
    const land = () => document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "instant" as ScrollBehavior });
    const seen = new ResizeObserver(land);
    const letGo = () => { seen.disconnect(); clearTimeout(timer); HANDS.forEach((h) => window.removeEventListener(h, letGo)); };
    const timer = setTimeout(letGo, ms);
    HANDS.forEach((h) => window.addEventListener(h, letGo, { passive: true }));
    seen.observe(document.body);
    return letGo;
  }, [ms]);
}
