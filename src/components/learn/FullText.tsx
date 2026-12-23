"use client";
/** The atlas in full (lib/cardiosense/findings/full.ts): a longer explanation, what usually happens next, and three
 *  questions to check yourself. Shown only for the statements written so far, with the review status in plain view. */
import { useState } from "react";
import { Explain } from "@/components/system/Explain";
import { REVIEWED, fullFor, type QuizItem } from "@/lib/cardiosense/findings/full";

export function FullText({ code }: { code: string }) {
  const f = fullFor(code);
  if (!f) return null;
  return (
    <div className="sp-fulls">
      <section className="sp-full" aria-labelledby="about-h">
        <h2 id="about-h" className="display-m">In more detail</h2>
        <div className="sp-full-body">
          {f.about.map((p, i) => <p key={i}><Explain>{p}</Explain></p>)}
          <p className="sp-full-fine">
            {REVIEWED ? `Written by CardioSense from the sources below; read by ${REVIEWED.by} on ${REVIEWED.on}.`
              : "Written by CardioSense from the sources below. Not yet checked by a clinician."}
          </p>
        </div>
      </section>
      <section className="sp-full" aria-labelledby="next-h">
        <h2 id="next-h" className="display-m">What usually happens next</h2>
        <ol className="sp-next">{f.next.map((n, i) => <li key={i}><span><Explain>{n}</Explain></span></li>)}</ol>
      </section>
      <section className="sp-full" aria-labelledby="quiz-h">
        <h2 id="quiz-h" className="display-m">Check yourself</h2>
        <Quiz items={f.quiz} />
      </section>
    </div>
  );
}

function Quiz({ items }: { items: QuizItem[] }) {
  const [picked, setPicked] = useState<(number | null)[]>(() => items.map(() => null));
  const done = picked.every((p) => p != null), right = picked.filter((p, k) => p === items[k].answer).length;
  return (
    <div className="fq">
      <ol>
        {items.map((q, k) => {
          const p = picked[k];
          return (
            <li key={q.ask}>
              <p className="fq-ask" id={`fq-${k}`}>{q.ask}</p>
              <div className="fq-opts" role="group" aria-labelledby={`fq-${k}`}>
                {q.options.map((o, j) => (
                  <button key={o} type="button" className="fq-opt" disabled={p != null} aria-pressed={p === j}
                    data-right={p != null && j === q.answer || undefined} data-wrong={p === j && j !== q.answer || undefined}
                    onClick={() => setPicked(picked.map((v, i) => (i === k ? j : v)))}>{o}</button>
                ))}
              </div>
              <div aria-live="polite">{p != null && <p className="fq-why"><b>{p === q.answer ? "Right." : "Not quite."}</b> {q.why}</p>}</div>
            </li>
          );
        })}
      </ol>
      {done && (
        <p className="fq-end" role="status">
          {right} of {items.length} right.{" "}
          <button type="button" className="pen-link" onClick={() => setPicked(items.map(() => null))}>Try again</button>
        </p>
      )}
    </div>
  );
}
