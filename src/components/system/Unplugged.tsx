"use client";
/** A lead that came off. Drag its plug back into the socket (or use the buttons beside it) and the signal returns. */
import "./system.css";
import { useCallback, useEffect, useRef, useState } from "react";

const BEAT = "M0 0H60C72 0 74 -9 84 -9S96 0 106 0H126L132 6L143 -46L154 14L160 0H182C202 0 208 -15 222 -15S242 0 256 0H300";

export function Unplugged({ onPlug, hint }: { onPlug: () => void; hint: string }) {
  const box = useRef<HTMLDivElement>(null), from = useRef<{ dx: number; dy: number } | null>(null);
  const [size, setSize] = useState({ w: 1200, h: 340 }), [at, setAt] = useState<{ x: number; y: number } | null>(null), [held, setHeld] = useState(false), [on, setOn] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const socket = { x: size.w * 0.62, y: size.h * 0.4 };
  const rest = { x: size.w * 0.36, y: size.h * 0.78 };
  const plug = on ? socket : at ?? rest;
  const done = useRef(onPlug);
  done.current = onPlug;
  useEffect(() => { if (!on) return; const id = setTimeout(() => done.current(), 1300); return () => clearTimeout(id); }, [on]);
  const drop = useCallback(() => {
    setHeld(false);
    from.current = null;
    setAt((p) => { if (p && Math.hypot(p.x - socket.x, p.y - socket.y) < 64) setOn(true); return null; });
  }, [socket.x, socket.y]);
  const cord = `M-20 ${size.h * 0.4} C ${size.w * 0.16} ${size.h * 0.4}, ${plug.x - 190} ${plug.y + (on ? 0 : 70)}, ${plug.x - 46} ${plug.y}`;
  return (
    <div className="up bleed" ref={box} data-on={on ? "" : undefined} data-held={held ? "" : undefined} aria-hidden>
      <svg width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`}>
        <path className="up-cord" d={cord} />
        <path className="up-cord" d={`M${socket.x + 34} ${socket.y}H${size.w + 10}`} data-far="" />
        {on && <g transform={`translate(${socket.x + 40} ${socket.y})`}><path className="up-beat" d={BEAT} pathLength={1} /><path className="up-beat" d={BEAT} pathLength={1} transform="translate(300 0)" style={{ animationDelay: ".45s" }} /></g>}
        <path className="up-socket" d={`M${socket.x + 34} ${socket.y}H${socket.x + 18}M${socket.x + 18} ${socket.y - 22}V${socket.y + 22}H${socket.x + 2}M${socket.x + 18} ${socket.y - 22}H${socket.x + 2}`} />
      </svg>
      <span className="up-plug" style={{ transform: `translate(${plug.x}px, ${plug.y}px)` }}
        onPointerDown={(e) => { if (on) return; const r = box.current!.getBoundingClientRect(); e.currentTarget.setPointerCapture?.(e.pointerId); from.current = { dx: plug.x - (e.clientX - r.left), dy: plug.y - (e.clientY - r.top) }; setHeld(true); setAt(plug); }}
        onPointerMove={(e) => { const f = from.current; if (!f) return; const r = box.current!.getBoundingClientRect(); setAt({ x: Math.min(size.w - 20, Math.max(50, e.clientX - r.left + f.dx)), y: Math.min(size.h - 24, Math.max(24, e.clientY - r.top + f.dy)) }); }}
        onPointerUp={drop} onPointerCancel={drop}>
        <svg width="64" height="40" viewBox="-46 -20 64 40"><path d="M-46 0H-34M-34 -14H-8Q2 -14 2 -4V4Q2 14 -8 14H-34Z" /><path d="M2 -6H14M2 6H14" /></svg>
      </span>
      <p className="up-hint" style={{ left: rest.x, top: rest.y + 34 }}>{hint}</p>
    </div>
  );
}
