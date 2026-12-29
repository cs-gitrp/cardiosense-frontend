"use client";
/** A reading as a card. Face down it shows when it was made and a flat line; turned over, its number and its own heartbeat. */
import { useKeepQuery, formatDay } from "@/components/keep/useKeep";
import type { Card } from "@/lib/keep/experiment";
import type { Experiment } from "@/lib/keep/types";
import "./experiment.css";

/** A few seconds of a recording, in millivolts. */
export interface Piece { v: number[]; fs: number }
export type Shown = Pick<Card, "ref" | "value" | "day" | "clock"> & Partial<Card>;

const two = (n: number) => String(n).padStart(2, "0");
export const clockOf = (c: Pick<Shown, "clock">) => (c.clock == null ? "" : `${two(Math.floor(c.clock / 60))}:${two(c.clock % 60)}`);
const short = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
/** "12 Dec 2026, 08:12", or as much of it as is known. */
export function whenOf(c: Shown): string {
  const date = c.day ? formatDay(c.day) : c.saved ? `No date, kept ${formatDay(new Date(c.saved).toISOString())}` : "";
  return [date, clockOf(c)].filter(Boolean).join(", ");
}

const SECONDS = 3.2, MM = 25;
/** The heartbeat on a card, drawn at the true shape of ECG paper: 25 mm a second across, 10 mm a millivolt up. */
export function Beat({ piece }: { piece: Piece }) {
  const n = Math.min(piece.v.length, Math.round(SECONDS * piece.fs)), v = piece.v.slice(0, n);
  if (n < 2) return null;
  const top = Math.max(...v) * 10 + 1.5, low = Math.min(...v) * 10 - 1.5, w = SECONDS * MM;
  const d = v.map((y, i) => `${i ? "L" : "M"}${((i / piece.fs) * MM).toFixed(1)} ${(top - y * 10).toFixed(1)}`).join("");
  return <svg className="xp-beat" viewBox={`0 0 ${w} ${(top - low).toFixed(1)}`} aria-hidden><path d={d} /></svg>;
}

/** Both sides of a card. What it says aloud belongs to whatever holds it. */
export function Faces({ card, up, piece, unit, big = false }: { card: Shown; up: boolean; piece?: Piece | null; unit: string; big?: boolean }) {
  const time = clockOf(card);
  return (
    <span className="xp-card" data-up={up || undefined} data-big={big || undefined} aria-hidden>
      <span className="xp-back">
        <b>{card.day ? short(card.day) : time || "No date"}</b>
        <span>{card.day ? time : ""}</span>
      </span>
      <span className="xp-face">
        {/* nothing about the number is on the page before the cards are turned */}
        {up && <><b>{card.value}</b><small>{unit}</small>{piece && <Beat piece={piece} />}</>}
      </span>
    </span>
  );
}

const middle = (v: number[]) => v.slice().sort((a, b) => a - b)[v.length >> 1] ?? 0;
function cut(v: number[], fs: number, from: number): Piece {
  const a = v.slice(Math.round(from * fs), Math.round((from + SECONDS) * fs)), m = middle(a);
  return { v: a.map((x) => x - m), fs };
}
/** Each card's own heartbeat, read from what My heart keeps: three seconds outside the noisy stretches. */
export function usePieces(refs: string[]): Record<string, Piece> {
  const key = refs.join(" ");
  const q = useKeepQuery(async (s) => {
    const out: Record<string, Piece> = {};
    for (const ref of refs) {
      const id = ref.slice(2);
      if (ref[0] === "s") {
        const x = (await s.strip(id))?.strip;
        if (!x?.display.signal.length) continue;
        const free = Array.from({ length: Math.max(1, Math.floor(x.seconds - SECONDS)) }, (_, i) => i).find((t) => !x.noise.segments.some((n) => n.start_s < t + SECONDS && n.end_s > t)) ?? 0;
        out[ref] = cut(x.display.signal, x.display.fs, free);
      } else {
        const d = (await s.reading(id))?.analysis.display, at = d ? Math.max(0, d.leads.indexOf("II")) : 0;
        if (d?.signal[at]?.length) out[ref] = cut(d.signal[at] as number[], d.fs, 0);
      }
    }
    return out;
  }, [key]);
  return q.state === "ready" ? q.data : {};
}

export const hrefOf = (c: Shown) => (!c.id ? null : c.kind === "strip" ? `/my-heart/watch/s/${encodeURIComponent(c.id)}` : `/my-heart/r/${encodeURIComponent(c.id)}`);
export const shortUnit = (m: Experiment["measure"]) => (m === "hr" ? "bpm" : "ms");
export const nameOf = (m: Experiment["measure"]) => (m === "hr" ? "heart rate" : "QTc");
