"use client";
/** What sync is, drawn: a reading leaves this browser sealed, waits on our server still sealed, and opens on the other
 *  device with the same key. The envelope makes the trip again after each sync; reduced motion shows it at rest. */
import { useEffect, useRef } from "react";
import { useReducedMotion } from "@/components/see/hooks";

const TRIP = "M 66 112 C 120 40, 170 40, 210 70 C 250 100, 300 104, 356 112";

export function Seal({ trip, here = 0, there = 0 }: { trip: number; here?: number; there?: number }) {
  const reduced = useReducedMotion();
  const line = useRef<SVGPathElement>(null), env = useRef<SVGGElement>(null);
  // at rest the envelope sits on the server; after each sync it makes the whole trip and rests at the other device
  useEffect(() => {
    const p = line.current, g = env.current;
    if (!p || !g || typeof p.getTotalLength !== "function") return;
    const len = p.getTotalLength();
    const place = (f: number) => { const at = p.getPointAtLength(len * f); g.setAttribute("transform", `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`); };
    if (trip === 0 || reduced) { place(trip === 0 ? 0.5 : 1); return; }
    let raf = 0;
    const t0 = performance.now(), ease = (x: number) => 1 - Math.pow(1 - x, 3.2);
    const step = (now: number) => { const x = Math.min(1, (now - t0) / 2200); place(ease(x)); if (x < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [trip, reduced]);
  return (
    <figure className="seal" aria-label="A reading leaves this browser sealed, stays sealed on our server, and opens on your other device with your key.">
      <svg viewBox="0 0 420 190" role="presentation" aria-hidden>
        <path ref={line} d={TRIP} className="seal-trip" />
        {/* this browser: a laptop */}
        <g className="seal-dev" transform="translate(14 78)">
          <rect x="6" y="0" width="92" height="58" rx="5" />
          <path d="M0 64 h104 l-6 8 h-92 z" />
          <path className="seal-ecg" d="M16 32 h16 l5 -12 l6 22 l5 -10 h40" />
        </g>
        {/* our server: a box with a lock, which never has the key */}
        <g className="seal-srv" transform="translate(178 116)">
          <rect x="0" y="0" width="64" height="44" rx="4" />
          <path d="M10 14 h44 M10 26 h44" />
          <rect x="22" y="-16" width="20" height="16" rx="3" className="seal-lock" />
          <path d="M26 -16 v-6 a6 6 0 0 1 12 0 v6" className="seal-shackle" />
        </g>
        {/* the other device: a phone */}
        <g className="seal-dev" transform="translate(354 70)">
          <rect x="0" y="0" width="44" height="80" rx="7" />
          <path d="M16 6 h12" />
          <path className="seal-ecg" d="M6 44 h7 l3 -9 l4 16 l3 -7 h15" data-on={there > 0 || undefined} />
        </g>
        <g ref={env} className="seal-env" transform="translate(210 70)">
          <rect x="-15" y="-10" width="30" height="20" rx="2.5" />
          <path d="M-15 -9 l15 11 l15 -11" />
          <circle cx="0" cy="3" r="4.2" className="seal-wax" />
        </g>
      </svg>
      <figcaption>
        <span><b>This browser</b>{here ? `${here} here` : ""}</span>
        <span><b>Our server</b>sealed, can&rsquo;t open it</span>
        <span><b>Your other device</b>{there ? `${there} kept in sync` : ""}</span>
      </figcaption>
    </figure>
  );
}
