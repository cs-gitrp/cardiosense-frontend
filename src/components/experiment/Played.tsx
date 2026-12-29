"use client";
/** Two finished experiments made of one real person's day-long recording, laid out ready to turn over. */
import { useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import type { Card } from "@/lib/keep/experiment";
import data from "@/lib/keep/experiment-examples.json";
import { Stage, type Lay } from "./Stage";
import type { Piece } from "./cards";

const EX = data.list.map((x) => {
  const pieces: Record<string, Piece> = {};
  const side = (s: 0 | 1) => x.cards[s].map((c, i): Card => {
    const ref = `x:${x.id}-${s}-${i}`;
    pieces[ref] = { v: c.piece, fs: data.fs };
    const [h, m] = c.clock.split(":").map(Number);
    return { ref, kind: "strip", id: "", value: c.value, day: null, at: null, clock: h * 60 + m, saved: 0, look: false, hr: c.value };
  });
  const sides: [Card[], Card[]] = [side(0), side(1)];
  const e: Lay = { measure: "hr", sides: x.sides as [string, string], each: sides[0].length, design: "groups" };
  return { id: x.id, e, t: { sides, days: [], ready: true }, pieces };
});

export function Played() {
  const [at, setAt] = useState(0), [open, setOpen] = useState(false), x = EX[at];
  const other = useMemo(() => EX[1 - at], [at]);
  return (
    <section className="xp-played" aria-labelledby="xp-played-h">
      <div className="xp-played-head">
        <h2 id="xp-played-h" className="display-m">{at ? "And one that can’t tell." : "Try one on a real heart."}</h2>
        <p>{at
          ? "The same man, the same day. Was his heart faster in the morning than in the afternoon?"
          : `${data.who}, wore a recorder for a day. Ten half-minutes of it lie here, each starting on the hour. Was his heart slower in the small hours than around midday?`}</p>
      </div>
      <Stage key={x.id} e={x.e} t={x.t} opened={false} onOpen={() => setOpen(true)} whose="His" pieces={x.pieces} />
      <p className="xp-src">
        {open && <button type="button" className="btn-secondary" onClick={() => { setAt(1 - at); setOpen(false); }}>{at ? "Back to the first one" : `Now one that can’t tell: ${other.e.sides[0]} or ${other.e.sides[1]}?`} <ArrowRight size={15} aria-hidden /></button>}
        <span>Recording: <a href={data.url} target="_blank" rel="noopener noreferrer" className="pen-link">MIT-BIH Normal Sinus Rhythm Database</a>, PhysioNet, Open Data Commons Attribution 1.0.</span>
      </p>
    </section>
  );
}
