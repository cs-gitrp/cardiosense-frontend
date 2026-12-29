"use client";
/** The readings still to be sorted, one at a time and face down. Throw the top card to a side, or use the buttons. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Card, Side } from "@/lib/keep/experiment";
import { formatDay } from "@/components/keep/useKeep";
import { Faces, hrefOf, shortUnit, whenOf } from "./cards";
import type { Lay } from "./Stage";

const FAR = 84;          // px: a card let go this far out goes to that side
const FLICK = 0.45;      // px a millisecond: or thrown this fast
const WHY = { full: "is full", taken: "already has one from this day" } as const;
type Why = keyof typeof WHY | "undated" | null;

export function Deck({ e, cards, why, onPlace, onLeave, onOver }: {
  e: Lay; cards: Card[]; why: (c: Card, side: Side) => Why;
  onPlace: (c: Card, side: Side, from: DOMRect) => void; onLeave: (c: Card) => void; onOver: (side: Side | null) => void;
}) {
  const el = useRef<HTMLDivElement>(null), drag = useRef<{ x: number; y: number; at: number; px: number; v: number } | null>(null);
  const [held, setHeld] = useState(false);
  const c = cards[0], shut: [Why, Why] = [why(c, 0), why(c, 1)];
  useEffect(() => { el.current?.animate?.([{ transform: "translateY(7px) scale(.97)" }, { transform: "none" }], { duration: 360, easing: "cubic-bezier(.16, 1, .3, 1)" }); }, [c.ref]);

  const place = (side: Side) => { if (!shut[side] && el.current) onPlace(c, side, el.current.getBoundingClientRect()); };
  const move = (x: number, y: number) => { if (el.current) el.current.style.transform = `translate(${x}px, ${y}px) rotate(${(x / 26).toFixed(2)}deg)`; };
  const sideAt = (x: number, v: number): Side | null => {
    const s: Side | null = x < -FAR || (v < -FLICK && x < -20) ? 0 : x > FAR || (v > FLICK && x > 20) ? 1 : null;
    return s != null && !shut[s] ? s : null;
  };
  const on = {
    onPointerDown: (p: React.PointerEvent) => {
      if (p.button) return;
      drag.current = { x: p.clientX, y: p.clientY, at: p.timeStamp, px: p.clientX, v: 0 };
      p.currentTarget.setPointerCapture?.(p.pointerId);
      setHeld(true);
    },
    onPointerMove: (p: React.PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      const dt = Math.max(1, p.timeStamp - d.at);
      d.v = d.v * 0.6 + ((p.clientX - d.px) / dt) * 0.4; d.px = p.clientX; d.at = p.timeStamp;
      const x = p.clientX - d.x;
      move(x, (p.clientY - d.y) * 0.35);
      onOver(sideAt(x, 0));
    },
    onPointerUp: (p: React.PointerEvent) => {
      const d = drag.current;
      drag.current = null; setHeld(false); onOver(null);
      if (!d || !el.current) return;
      const x = p.clientX - d.x, s = sideAt(x, p.timeStamp - d.at > 80 ? 0 : d.v), was = el.current.style.transform;
      if (s != null) { place(s); el.current.style.transform = ""; return; }
      el.current.style.transform = "";
      if (was) el.current.animate?.([{ transform: was }, { transform: "none" }], { duration: 480, easing: "cubic-bezier(.2, 1.4, .4, 1)" });
    },
    onPointerCancel: () => { drag.current = null; setHeld(false); onOver(null); if (el.current) el.current.style.transform = ""; },
  };
  const reason = shut[0] === "undated" ? "This one has no date, so there is no day to match it with"
    : ([0, 1] as Side[]).flatMap((s) => { const w = shut[s]; return w && w !== "undated" ? [`“${e.sides[s]}” ${WHY[w]}`] : []; }).join(", and ");
  return (
    <div className="xp-deck" role="group" aria-label="Next reading to sort">
      <p className="xp-left" aria-live="polite">{cards.length === 1 ? "1 to sort" : `${cards.length} to sort`}</p>
      <div className="xp-pile" data-more={Math.min(3, cards.length) - 1} onKeyDown={(k) => { if (k.key === "ArrowLeft") { k.preventDefault(); place(0); } else if (k.key === "ArrowRight") { k.preventDefault(); place(1); } }}>
        <div ref={el} key={c.ref} className="xp-top" data-held={held || undefined} tabIndex={0} role="group"
          aria-label={`${whenOf(c)}, ${c.kind === "strip" ? "from a watch" : "12-lead ECG"}, face down. Left arrow: ${e.sides[0]}. Right arrow: ${e.sides[1]}.`} {...on}>
          <Faces card={c} up={false} unit={shortUnit(e.measure)} big />
        </div>
      </div>
      <p className="xp-which">{c.day ? formatDay(c.day) : whenOf(c)}<small>{c.kind === "strip" ? "From a watch" : "12-lead ECG"}</small></p>
      <div className="xp-ways">
        <button type="button" className="btn-secondary" onClick={() => place(0)} disabled={!!shut[0]}><ArrowLeft size={16} aria-hidden /><span>{e.sides[0]}</span></button>
        <button type="button" className="btn-secondary" onClick={() => place(1)} disabled={!!shut[1]}><span>{e.sides[1]}</span><ArrowRight size={16} aria-hidden /></button>
      </div>
      {reason && <p className="xp-why">{reason}.</p>}
      <button type="button" className="pen-link" onClick={() => onLeave(c)}>Leave it out</button>
      {c.look && <p className="xp-look"><b>Look at this one first.</b> Its rhythm looked like atrial fibrillation, and that matters more than this question. <Link href={hrefOf(c)!} className="pen-link">Open it</Link></p>}
    </div>
  );
}
