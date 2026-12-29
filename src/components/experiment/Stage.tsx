"use client";
/** The table: two trays with room for the readings each side needs, and whatever stands between them (the deck, or the
 *  button that turns the cards over). Turning them over plays once; after that the answer lies where the cards were. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/components/see/hooks";
import { answerOf, wordsOf, type Card, type Side, type Table } from "@/lib/keep/experiment";
import type { Experiment } from "@/lib/keep/types";
import { Answer } from "./Answer";
import { Faces, shortUnit, whenOf, type Piece } from "./cards";
import { formatDay } from "@/components/keep/useKeep";

const useLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;
export type Lay = Pick<Experiment, "measure" | "sides" | "each" | "design">;
/** A card on its way from the deck to its tray: where it was let go. */
export interface Flight { ref: string; from: DOMRect }

function Laid({ card, up, delay, piece, e, side, onPick, flight }: {
  card: Card; up: boolean; delay: number; piece?: Piece; e: Lay; side: Side; onPick?: (c: Card, el: HTMLElement) => void; flight: React.MutableRefObject<Flight | null>;
}) {
  const el = useRef<HTMLElement>(null);
  useLayout(() => {
    const f = flight.current, me = el.current;
    if (!f || f.ref !== card.ref || !me?.animate) return;
    flight.current = null;
    const to = me.getBoundingClientRect();
    me.animate([{ transform: `translate(${f.from.left - to.left}px, ${f.from.top - to.top}px) scale(${(f.from.width / to.width).toFixed(3)})`, zIndex: 5 }, { transform: "none", zIndex: 5 }],
      { duration: 520, easing: "cubic-bezier(.2, 1.1, .3, 1)" });
    // only as it lands
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const faces = <Faces card={card} up={up} piece={piece} unit={shortUnit(e.measure)} />;
  const p = { "data-ref": card.ref, style: { "--d": `${delay}ms` } as React.CSSProperties, className: "xp-laid" };
  return onPick && !up
    ? <button type="button" ref={el as React.RefObject<HTMLButtonElement>} {...p} onClick={(x) => onPick(card, x.currentTarget)} aria-label={`${whenOf(card)}, laid on “${e.sides[side]}”. Pick it up again`}>{faces}</button>
    : <span ref={el as React.RefObject<HTMLSpanElement>} {...p}><span className="sr-only">{up ? `${card.value} ${shortUnit(e.measure)}, ${whenOf(card)}` : `${whenOf(card)}, face down`}</span>{faces}</span>;
}

function Tray({ e, t, side, up, over, pieces, onPick, flight }: {
  e: Lay; t: Pick<Table, "sides" | "days">; side: Side; up: boolean; over: boolean; pieces: Record<string, Piece>; onPick?: (c: Card, el: HTMLElement) => void; flight: React.MutableRefObject<Flight | null>;
}) {
  // same-day: the same place in both trays is the same day, and a missing half keeps its place
  const slots: { card: Card | null; day?: string }[] = e.design === "pairs" ? t.days.map((d) => ({ card: d.cards[side], day: d.day })) : t.sides[side].map((card) => ({ card }));
  while (slots.length < e.each) slots.push({ card: null });
  const n = slots.filter((s) => s.card).length;
  return (
    <section className="xp-tray" data-side={side} data-over={over || undefined} data-each={e.each} aria-label={`${e.sides[side]}: ${n} of ${e.each}`}>
      <h2><span>{e.sides[side]}</span><small aria-hidden>{n} of {e.each}</small></h2>
      <ol>
        {slots.map((s, i) => (
          <li key={s.card?.ref ?? `free-${i}`} data-free={!s.card || undefined}>
            {s.card ? <Laid card={s.card} e={e} side={side} up={up} delay={(2 * i + side) * (e.each > 5 ? 55 : 90)} piece={pieces[s.card.ref]} onPick={onPick} flight={flight} />
              : <span className="xp-slot">{s.day && <small>{formatDay(s.day).replace(/ \d{4}$/, "")}<br />other half</small>}</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Stage({ e, t, opened, onOpen, whose, pieces, story, between, over = null, onPick, flight, onLanded }: {
  e: Lay; t: Pick<Table, "sides" | "days" | "ready">; opened: boolean; onOpen: () => void; whose: string; pieces: Record<string, Piece>;
  /** These are the person's own readings: dots open them. */ story?: boolean;
  /** What stands between the trays while there is still something to sort. */ between?: React.ReactNode;
  over?: Side | null; onPick?: (c: Card, el: HTMLElement) => void; flight?: React.MutableRefObject<Flight | null>;
  /** The cards have turned and the answer is on the table. */ onLanded?: () => void;
}) {
  const still = useReducedMotion(), root = useRef<HTMLDivElement>(null), none = useRef<Flight | null>(null), wait = useRef(0);
  const [phase, setPhase] = useState<"sort" | "turn" | "answer">(opened ? "answer" : "sort");
  const [from, setFrom] = useState<Map<string, DOMRect> | null>(null);
  useEffect(() => () => clearTimeout(wait.current), []);
  // back to sorting, or opened in another tab
  useEffect(() => { setPhase((p) => (opened ? (p === "turn" ? p : "answer") : "sort")); if (!opened) setFrom(null); }, [opened]);

  const land = useCallback(() => {
    const m = new Map<string, DOMRect>();
    root.current?.querySelectorAll<HTMLElement>("[data-ref]").forEach((x) => m.set(x.dataset.ref!, x.getBoundingClientRect()));
    setFrom(m);
    setPhase("answer");
    onLanded?.();
  }, [onLanded]);
  const turn = () => {
    setPhase("turn");
    onOpen();
    wait.current = window.setTimeout(land, still ? 0 : 2 * e.each * (e.each > 5 ? 55 : 90) + 1500);
  };

  const a = phase === "answer" ? answerOf(e, t) : null;
  if (phase === "answer" && a) return <div className="xp-stage" data-phase="answer"><Answer e={e} a={a} said={wordsOf(e, a, whose)} from={from} still={still} pieces={pieces} story={story} /></div>;
  const up = phase === "turn", tray = (side: Side) => <Tray e={e} t={t} side={side} up={up} over={over === side} pieces={pieces} onPick={onPick} flight={flight ?? none} />;
  return (
    <div className="xp-stage" data-phase={phase} ref={root}>
      {tray(0)}
      <div className="xp-between">
        {up ? <p className="xp-hush" role="status">Turning them over</p>
          : t.ready ? (
            <div className="xp-ready">
              <p>All {2 * e.each} are in.</p>
              <button type="button" className="btn-primary" onClick={turn}>Turn them over</button>
            </div>
          ) : between}
      </div>
      {tray(1)}
    </div>
  );
}
