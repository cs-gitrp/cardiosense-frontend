"use client";
/** "Beside yours": one of the map's nearby recordings opened as a real beat next to the person's own (GET
 *  /v1/neighbours/{id}). Nothing is compared, scored or marked: a neighbour is only near in what the model sees, and the
 *  labels are what that recording's cardiologists wrote, not our reading of it. */
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { API_URL } from "@/lib/cardiosense/client";
import { BeatMorph } from "@/components/twin/BeatMorph";
import type { Twin } from "@/components/twin/types";
import { FindingLink } from "./MapParts";
import "@/components/twin/twin.css";

type Beat = NonNullable<Twin["beat"]>;
export interface Neighbour {
  ecg_id: number; fs?: number; t0_index?: number; age: number | null; sex: "m" | "f" | null; beats_averaged: number;
  leads: string[]; unusable: string[]; wave_mv: ((number | null)[] | null)[];
  labels: { dominant: { code: string; name: string } | null; statements: { code: string; name: string }[]; about: string };
  note: string; source: string; licence: string;
}

type State = { k: "loading" } | { k: "ok"; n: Neighbour } | { k: "error"; msg: string };

export function whoOf(n: Pick<Neighbour, "age" | "sex">): string {
  const who = n.sex === "f" ? "woman" : n.sex === "m" ? "man" : "person";
  return n.age != null ? `A ${n.age}-year-old ${who}` : `A ${who} of unknown age`;
}

export const SAME_QUESTION = "Do they have the same condition as me?";

export function Beside({ id, you, onClose, onAsk }: { id: number; you: Beat; onClose: () => void; onAsk?: (q: string) => void }) {
  const [s, setS] = useState<State>({ k: "loading" });
  const [lead, setLead] = useState(1);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    setS({ k: "loading" });
    fetch(`${API_URL}/v1/neighbours/${id}`, { signal: ctrl.signal })
      .then(async (r) => (r.ok ? setS({ k: "ok", n: await r.json() }) : setS({ k: "error", msg: r.status === 404 ? "This recording has no average beat we can show." : "It couldn\u2019t be opened just now. Try again in a moment." })))
      .catch((e) => { if (e?.name !== "AbortError") setS({ k: "error", msg: "It couldn\u2019t be opened: the connection failed." }); });
    return () => ctrl.abort();
  }, [id]);
  useEffect(() => { head.current?.focus({ preventScroll: true }); head.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }); }, [id]);

  // the two beats share one frame; a neighbour in another frame (sample rate or QRS-onset sample) is not drawn beside yours
  const sameFrame = s.k === "ok" && (s.n.fs ?? 250) === you.fs && (s.n.t0_index ?? 100) === you.t0_index && s.n.wave_mv.length === you.leads.length;
  const pair: Beat | null = s.k === "ok" && sameFrame ? { ...you, twin: s.n.wave_mv } : null;
  const ok = (i: number) => !!pair?.you[i] && !!pair?.twin[i];
  const at = pair && ok(lead) ? lead : pair ? Math.max(0, pair.leads.findIndex((_, i) => ok(i))) : 0;
  return (
    <section className="bs" aria-labelledby={`bs-${id}`}>
      <div className="bs-head">
        <div>
          <p className="kick">Beside yours</p>
          <h3 id={`bs-${id}`} ref={head} tabIndex={-1} className="title-item">ECG {id}{s.k === "ok" ? `: ${whoOf(s.n).toLowerCase().replace(/^a /, "a ")}` : ""}</h3>
        </div>
        <button type="button" className="bs-x" onClick={onClose} aria-label="Close this recording"><X size={18} aria-hidden /></button>
      </div>
      {s.k === "loading" && <p role="status" className="bs-fine">Opening its average beat…</p>}
      {s.k === "error" && <p role="alert" className="bs-fine">{s.msg}</p>}
      {s.k === "ok" && !pair && <p role="alert" className="bs-fine">This recording’s beat is stored in a different frame from yours, so the two can’t be drawn side by side honestly.</p>}
      {s.k === "ok" && pair && (
        <>
          <p className="cal bs-note">{s.n.note}</p>
          <div className="nt-pair bs-pair">
            {([["Your beat", 0], [`ECG ${id}`, 1]] as const).map(([title, k]) => (
              <figure key={title}>
                <figcaption><b>{title}</b><span>lead {pair.leads[at]}</span></figcaption>
                <BeatMorph beat={pair} leadIndex={at} t={k} marks={[]} label={`${title}, lead ${pair.leads[at]}.`} ghost={false} />
              </figure>
            ))}
          </div>
          <div className="bs-leads" role="radiogroup" aria-label="Lead">
            {pair.leads.map((name, i) => (
              <button key={name} type="button" role="radio" aria-checked={i === at} disabled={!ok(i)} className="nt-lead" data-on={i === at || undefined}
                title={ok(i) ? undefined : "This lead could not be read on one of the two"} onClick={() => setLead(i)}>{name}</button>
            ))}
          </div>
          <div className="bs-labels">
            <p className="bs-lab-h">What its cardiologists wrote</p>
            {s.n.labels.statements.length
              ? <ul>{s.n.labels.statements.map((st) => <li key={st.code}><FindingLink code={st.code} /></li>)}</ul>
              : <p className="bs-fine">Nothing was written on this recording.</p>}
            <p className="bs-fine">{s.n.labels.about}</p>
          </div>
          {onAsk && <p className="bs-ask"><span>Ask CardioBot</span><button type="button" className="bs-chip" onClick={() => onAsk(SAME_QUESTION)}>{SAME_QUESTION}</button></p>}
          <p className="bs-fine">Both at true paper scale, lined up where the main spike starts; ECG {id} is the average of its {s.n.beats_averaged} beats. From {s.n.source}.</p>
        </>
      )}
    </section>
  );
}
