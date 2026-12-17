"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { BeatClock } from "./clock";

/** True when the device asks for less motion. */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);
  return reduced;
}

/** The clock's time as React state (for parts that re-render each frame, which are all small). */
export function useClockTime(clock: BeatClock): number {
  return useSyncExternalStore(clock.subscribe, clock.get, clock.get);
}

/** A CSS custom property's current value on an element (for canvas drawing in the current theme). */
export function cssVar(el: Element | null, name: string, fallback: string): string {
  if (!el || typeof getComputedStyle !== "function") return fallback;
  return getComputedStyle(el).getPropertyValue(name).trim() || fallback;
}
