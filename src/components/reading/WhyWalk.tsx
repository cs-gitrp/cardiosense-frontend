"use client";
/** "Show me where": a short walk through the beat behind one finding. Each step draws the real typical beat of one lead
 *  on paper and shades the part that was measured. Steps come only from measured reasons (lib/cardiosense/walk). */
import { Explain } from "@/components/system/Explain";
import "./walk.css";
import { useId, useMemo, useState } from "react";
import { buildSee } from "@/lib/see";
import type { Analysis } from "@/lib/cardiosense/types";
import { walkSteps, windowOf, type WalkStep } from "@/lib/cardiosense/walk";
import { howSure } from "@/lib/cardiosense/words";

const PART_NAME = { p: "the P wave", pr: "the PR interval", qrs: "the QRS", st: "the ST segment", t: "the T wave", qt: "the QT interval", beat: "the beat" };

export function WhyWalk({ code, name, analysis }: { code: string; name: string; analysis: Analysis }) {
  const steps = useMemo(() => walkSteps(code, analysis), [code, analysis]);
  const [open, setOpen] = useState(false);
  const id = useId();
  if (!steps.length) return null;
  return (
    <div className="ww">
      <button type="button" className="pen-link ww-go" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {open ? "Close the walk" : "Show me where"}
      </button>
      {open && <Walk id={id} steps={steps} name={name} code={code} analysis={analysis} />}
    </div>
  );
}

function Walk({ id, steps, name, code, analysis }: { id: string; steps: WalkStep[]; name: string; code: string; analysis: Analysis }) {
  const see = useMemo(() => buildSee(analysis), [analysis]);
  const [i, setI] = useState(0);
  const st = analysis.diagnosis.statements.find((s) => s.code === code);
  const last = i === steps.length;
  const s = steps[Math.min(i, steps.length - 1)];
  return (
    <div id={id} className="ww-box" role="group" aria-label={`Where ${name} shows`}>
      <div className="ww-beat">{see.ok ? <Beat key={`${i}`} see={see} step={s} /> : <p className="ww-fine">The beat couldn&rsquo;t be drawn from this recording.</p>}</div>
      <div className="ww-say" aria-live="polite">
        <p className="kick">{last ? "Putting it together" : `Step ${i + 1} of ${steps.length}${s.lead ? `, lead ${s.lead}` : ""}`}</p>
        {last ? (
          <>
            <p className="title-sub">That is what the reading saw</p>
            <p>{st ? howSure(st) ?? "" : ""} The model reads the whole pattern; these steps show the parts that could be named and measured.</p>
          </>
        ) : (
          <>
            <p className="title-sub"><Explain>{s.title}</Explain></p>
            <p>{s.text}</p>
            {s.usual && <p className="ww-fine">Normal ECGs here: {s.usual}. That is the middle of normal training ECGs, not a clinical range.</p>}
            <p className="ww-fine">Shaded: {PART_NAME[s.part]}{s.lead ? ` in lead ${s.lead}` : ""}.</p>
          </>
        )}
        <div className="ww-nav">
          <button type="button" className="btn-secondary" disabled={i === 0} onClick={() => setI(i - 1)}>Back</button>
          {!last && <button type="button" className="btn-primary" onClick={() => setI(i + 1)}>{i === steps.length - 1 ? "Finish" : "Next"}</button>}
          <span className="ww-dots" aria-hidden>{[...steps, null].map((_, k) => <i key={k} data-on={k === i || undefined} />)}</span>
        </div>
      </div>
    </div>
  );
}

/** One lead's typical beat at true paper scale (25 mm/s, 10 mm/mV), the measured part shaded, written in by the pen. */
function Beat({ see, step }: { see: Extract<ReturnType<typeof buildSee>, { ok: true }>; step: WalkStep }) {
  const mb = see.mb, lead = (step.lead && mb.leads[step.lead as keyof typeof mb.leads] ? step.lead : see.stripLead) as keyof typeof mb.leads;
  const y = mb.leads[lead]!, from = -mb.preMs, to = mb.postMs, W = (to - from) * 0.025;
  let lo = -0.6, hi = 1.2; for (let k = 0; k < y.length; k++) { lo = Math.min(lo, y[k]); hi = Math.max(hi, y[k]); }
  const top = Math.ceil(hi * 2 + 0.3) / 2, H = (top - Math.floor(lo * 2 - 0.3) / 2) * 10;
  const x = (ms: number) => (ms - from) * 0.025, Y = (v: number) => (top - v) * 10;
  let d = ""; for (let k = 0; k < y.length; k++) d += `${k ? "L" : "M"}${x(((k - mb.pre) * 1000) / mb.fs).toFixed(2)} ${Y(y[k]).toFixed(2)}`;
  const w = windowOf(step.part, see.timings);
  const grid: string[] = [], major: string[] = [];
  for (let gx = 0; gx <= W; gx++) (gx % 5 ? grid : major).push(`M${gx} 0V${H}`);
  for (let gy = 0; gy <= H; gy++) (gy % 5 ? grid : major).push(`M0 ${gy}H${W}`);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Typical beat, lead ${lead}${w ? `, ${PART_NAME[step.part]} shaded` : ""}`} className="ww-svg">
      <rect width={W} height={H} className="ww-paper" />
      <path d={grid.join("")} className="ww-minor" /><path d={major.join("")} className="ww-major" />
      {w && <rect x={x(w[0])} y={0} width={Math.max(0.6, x(w[1]) - x(w[0]))} height={H} className="ww-shade" />}
      <path d={d} className="ww-trace" pathLength={1} />
      <text x={1.2} y={3.4} className="ww-lead">{lead}</text>
    </svg>
  );
}
