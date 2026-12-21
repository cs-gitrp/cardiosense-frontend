"use client";
/** What a second opinion is worth: how often the main reader's "likely" was right, by how the three readers stood
 *  (GET /v1/council/model). Left out when the server has no second reader. */
import { useEffect, useState } from "react";
import { API_URL } from "@/lib/cardiosense/client";
import { int } from "@/lib/cardiosense/hood/format";
import { Whisker } from "./Whisker";

type Share = { share: number; ci95: [number, number]; k: number; n: number };
type Card = { council?: { findings: number; model_likely?: Partial<Record<"agree" | "cant_tell" | "disagree", Share>> } };
const ROWS = [["agree", "All who vote agree"], ["cant_tell", "One of them can’t tell"], ["disagree", "They disagree"]] as const;

export function CouncilWorth() {
  const [c, setC] = useState<Card["council"] | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    fetch(`${API_URL}/v1/council/model`, { signal: ctrl.signal }).then((r) => (r.ok ? r.json() : null)).then((d: Card | null) => setC(d?.council ?? null)).catch(() => {});
    return () => ctrl.abort();
  }, []);
  const m = c?.model_likely;
  if (!c || !m) return null;
  return (
    <section className="ev-sec" aria-labelledby="cw-h">
      <div className="ev-head">
        <h2 id="cw-h" className="display-m">What a second opinion is worth</h2>
        <p className="lede">Three readers vote on {c.findings} findings: the model, a second one that works from measurements, and the textbook. When the model says likely, this is how often it was right.</p>
      </div>
      <ul className="ev-worth">
        {ROWS.map(([k, name]) => { const r = m[k]; return r && (
          <li key={k}>
            <p className="figure">{Math.round(r.share * 100)}<small>in 100</small></p>
            <Whisker v={r.share} lo={r.ci95[0]} hi={r.ci95[1]} min={0} max={1} />
            <p><b>{name}</b></p>
            <p>{int(r.k)} of {int(r.n)} calls, 95% CI {Math.round(r.ci95[0] * 100)} to {Math.round(r.ci95[1] * 100)}</p>
          </li>
        ); })}
      </ul>
      <p className="ev-foot">The model and the second reader learned from the same ECGs, so their agreement is not independent proof. A disagreement never changes the call; it says how careful to be.</p>
    </section>
  );
}
