"use client";
/** "Read your own beat, part by part": six steps taught on the person's own typical beat, then three questions answered
 *  on it. The words and numbers come from lib/cardiosense/lesson; the drawing is the walk's paper beat. */
import "./walk.css";
import "./lesson.css";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Explain } from "@/components/system/Explain";
import { buildSee } from "@/lib/see";
import type { Analysis } from "@/lib/cardiosense/types";
import { lessonOf, type Lesson } from "@/lib/cardiosense/lesson";
import { PaperBeat, type See } from "./WhyWalk";

export function OwnLesson({ analysis }: { analysis: Analysis }) {
  const see = useMemo(() => buildSee(analysis), [analysis]);
  const lesson = useMemo(() => (see.ok ? lessonOf(analysis, see.stripLead, see.timings.pOn != null) : null), [analysis, see]);
  const [open, setOpen] = useState(false);
  if (!see.ok || !lesson) return null;
  return (
    <section className="ol slip" aria-labelledby="ol-h">
      <div className="ol-head">
        <div>
          <p className="kick">Learn on your own ECG</p>
          <h2 id="ol-h" className="title-item">Read your own beat, part by part</h2>
          <p className="ol-lede">Six short steps on your typical beat, then three questions. About two minutes.</p>
        </div>
        <button type="button" className={open ? "btn-secondary" : "btn-primary"} aria-expanded={open} aria-controls="ol-box" onClick={() => setOpen((o) => !o)}>
          {open ? "Close" : "Start"}
        </button>
      </div>
      {open && <Run see={see} lesson={lesson} />}
    </section>
  );
}

function Run({ see, lesson }: { see: See; lesson: Lesson }) {
  const { steps, questions } = lesson;
  const [i, setI] = useState(0);                       // 0..steps-1 = steps, then questions, then the end
  const [picked, setPicked] = useState<(number | null)[]>(() => questions.map(() => null));
  const q = i - steps.length, end = q >= questions.length;
  const total = steps.length + questions.length;
  const right = picked.filter((p, k) => p === questions[k].answer).length;

  let beat, say;
  if (i < steps.length) {
    const s = steps[i];
    beat = <PaperBeat key={s.key} see={see} shade={s.shade.map((part) => ({ part }))} />;
    say = (
      <>
        <p className="kick">Step {i + 1} of {steps.length}</p>
        <p className="title-sub"><Explain>{s.title}</Explain></p>
        <p>{s.text}</p>
        {s.number && (
          <p className="ol-num">
            <span className="ol-num-l">{s.number.label}</span>
            <span className="ol-num-v">{s.number.value}<i>{s.number.unit}</i></span>
            <span className="ol-num-u" data-out={s.number.outside || undefined}>Usual {s.number.usual} {s.number.unit}{s.number.outside ? ": outside it" : ""}</span>
          </p>
        )}
        {s.missing && <p className="ww-fine">{s.missing}</p>}
      </>
    );
  } else if (!end) {
    const Q = questions[q], p = picked[q];
    beat = <PaperBeat key={`q${q}`} see={see} shade={(Q.bands ?? []).map((part, k) => ({ part, label: String(k + 1) }))} />;
    say = (
      <>
        <p className="kick">Question {q + 1} of {questions.length}</p>
        <p className="title-sub">{Q.ask}</p>
        <div className="ol-opts" role="group" aria-label="Answers">
          {Q.options.map((o, k) => (
            <button key={o} type="button" className="ol-opt" disabled={p != null} aria-pressed={p === k}
              data-right={p != null && k === Q.answer || undefined} data-wrong={p === k && k !== Q.answer || undefined}
              onClick={() => setPicked(picked.map((v, j) => (j === q ? k : v)))}>{o}</button>
          ))}
        </div>
        <div aria-live="polite">{p != null && <p className="ol-why"><b>{p === Q.answer ? "Right." : "Not quite."}</b> {Q.why}</p>}</div>
      </>
    );
  } else {
    beat = <PaperBeat key="end" see={see} shade={[{ part: "qrs" }]} />;
    say = (
      <>
        <p className="kick">Done</p>
        <p className="title-sub">{right} of {questions.length} right</p>
        <p>{right === questions.length ? "You can now find the main parts on your own ECG." : "Go back through the steps any time; the parts sit in the same order on every beat."} What the parts add up to is in the findings above.</p>
        <p><Link href="/learn" className="pen-link">More in the atlas</Link></p>
      </>
    );
  }
  const waiting = !end && q >= 0 && picked[q] == null;
  return (
    <div id="ol-box" className="ww-box ol-box" role="group" aria-label="Lesson on your own beat">
      <div className="ww-beat">{beat}</div>
      <div className="ww-say" aria-live="polite">
        {say}
        <div className="ww-nav">
          <button type="button" className="btn-secondary" disabled={i === 0} onClick={() => setI(i - 1)}>Back</button>
          {end
            ? <button type="button" className="btn-primary" onClick={() => { setI(0); setPicked(questions.map(() => null)); }}>Start again</button>
            : <button type="button" className="btn-primary" disabled={waiting} onClick={() => setI(i + 1)}>{i === total - 1 ? "See how you did" : i === steps.length - 1 ? "On to the questions" : "Next"}</button>}
          <span className="ww-dots" aria-hidden>{Array.from({ length: total + 1 }, (_, k) => <i key={k} data-on={k === i || undefined} />)}</span>
        </div>
      </div>
    </div>
  );
}
