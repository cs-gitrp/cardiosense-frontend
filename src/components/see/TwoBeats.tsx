"use client";
/** Two beats, one on top of the other: pick any beat of the recording and lay it over the typical beat, lined up on R,
 *  at true paper scale (25 mm/s, 10 mm/mV). The first shown is the first early or different-shaped beat, if any.
 *  Nothing is marked: the page says only what the rhythm measured about that beat. */
import "./twobeats.css";
import "@/components/reading/walk.css";
import { useMemo, useState } from "react";
import { buildSee, type Lead } from "@/lib/see";
import { aboutBeat, beatCut, cuttable, firstBeat } from "@/lib/see/compare";
import type { Analysis } from "@/lib/cardiosense/types";

const LEADS: Lead[] = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];

export function TwoBeats({ analysis }: { analysis: Analysis }) {
  const see = useMemo(() => buildSee(analysis), [analysis]);
  const first = useMemo(() => (see.ok ? firstBeat(see.set, see.mb, see.rhythm) : null), [see]);
  const [pick, setPick] = useState<number | null>(null);
  const [lead, setLead] = useState<Lead | null>(null);
  if (analysis.diagnosis?.status === "refused" || !see.ok || !first || see.rhythm.beats.length < 3) return null;
  const { set, mb, rhythm } = see;
  const at = pick ?? first.index, L = lead ?? see.stripLead;
  const one = beatCut(set, mb, rhythm.beats[at].sample, L), typical = mb.leads[L];
  const anyFlag = rhythm.beats.some((b) => b.early || b.shape === "different");
  return (
    <section className="tb" aria-labelledby="tb-h">
      <div className="tb-head">
        <p className="kick">Compare beats</p>
        <h3 id="tb-h" className="title-item">Two beats, one on top of the other</h3>
        <p className="tb-lede">
          Pick any beat of your recording to lay it over your typical beat, lined up on the main spike.
          {anyFlag ? " The first one shown is the first that came early or looks different." : " None of your beats came early or looked different, so the first one shown is from the middle."}
        </p>
      </div>
      <Strip see={see} at={at} onPick={setPick} />
      <div className="tb-body">
        <figure className="tb-fig">
          {one && typical ? <Overlay one={one} typical={typical} fs={mb.fs} pre={mb.pre} label={`Beat ${at + 1} over your typical beat, lead ${L}`} />
            : <p className="tb-fine">This beat can&rsquo;t be drawn in lead {L}.</p>}
          <figcaption className="tb-key">
            <span><i data-k="one" />Beat {at + 1}</span>
            <span><i data-k="typical" />Your typical beat, the middle of {mb.nBeats}</span>
            <span className="tb-lead">lead {L}</span>
          </figcaption>
        </figure>
        <div className="tb-say">
          <p aria-live="polite">{aboutBeat(rhythm, at)}</p>
          <div className="nt-leads tb-leads" role="radiogroup" aria-label="Lead">
            {LEADS.map((l) => (
              <button key={l} type="button" role="radio" aria-checked={l === L} className="nt-lead" data-on={l === L || undefined}
                disabled={!set.leads[l]} title={set.leads[l] ? undefined : "This lead could not be read"} onClick={() => setLead(l)}>{l}</button>
            ))}
          </div>
          <p className="tb-fine">Both from this recording, at true paper scale, nothing marked. A beat that differs is not by itself a finding: the reading above says what was found.</p>
        </div>
      </div>
    </section>
  );
}

/** The whole recording in the strip lead, one band per beat to pick; early and different beats flagged. */
function Strip({ see, at, onPick }: { see: Extract<ReturnType<typeof buildSee>, { ok: true }>; at: number; onPick: (i: number) => void }) {
  const { set, mb, rhythm, stripLead } = see;
  const x = set.leads[stripLead]!, n = set.n, step = Math.max(1, Math.floor(n / 1400));
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i += step) if (Number.isFinite(x[i])) { lo = Math.min(lo, x[i]); hi = Math.max(hi, x[i]); }
  const H = 60, W = 1000, X = (i: number) => (i / (n - 1)) * W, Y = (v: number) => H - 6 - ((v - lo) / (hi - lo || 1)) * (H - 12);
  let d = "";
  for (let i = 0; i < n; i += step) if (Number.isFinite(x[i])) d += `${d ? "L" : "M"}${X(i).toFixed(1)} ${Y(x[i]).toFixed(1)}`;
  const mid = (i: number) => (i === 0 ? 0 : (rhythm.beats[i - 1].sample + rhythm.beats[i].sample) / 2);
  const end = (i: number) => (i === rhythm.beats.length - 1 ? n - 1 : (rhythm.beats[i].sample + rhythm.beats[i + 1].sample) / 2);
  return (
    <div className="tb-strip">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden className="tb-strip-svg">
        {rhythm.beats.map((b, i) => (
          <rect key={i} x={X(mid(i))} y={0} width={Math.max(1, X(end(i)) - X(mid(i)))} height={H} className="tb-band" data-on={i === at || undefined} />
        ))}
        <path d={d} className="tb-strip-trace" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="tb-picks" role="radiogroup" aria-label={`Beats, lead ${stripLead}`}>
        {rhythm.beats.map((b, i) => {
          const ok = cuttable(set, mb, rhythm, i), flag = b.early ? "early" : b.shape === "different" ? "different" : null;
          return (
            <button key={i} type="button" role="radio" aria-checked={i === at} disabled={!ok}
              style={{ left: `${(mid(i) / (n - 1)) * 100}%`, width: `${((end(i) - mid(i)) / (n - 1)) * 100}%` }}
              aria-label={`Beat ${i + 1}${flag ? `, ${flag}` : ""}${ok ? "" : ", at the edge of the recording"}`}
              onClick={() => onPick(i)} data-flag={flag ?? undefined}>
              {flag && <span className="tb-flag" aria-hidden>{flag === "early" ? "early" : "different"}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The chosen beat over the typical beat at 25 mm/s and 10 mm/mV, on paper, lined up on R. */
function Overlay({ one, typical, fs, pre, label }: { one: Float64Array; typical: Float64Array; fs: number; pre: number; label: string }) {
  const len = Math.min(one.length, typical.length), W = (len / fs) * 25;
  let lo = -0.5, hi = 1;
  for (let i = 0; i < len; i++) { lo = Math.min(lo, one[i], typical[i]); hi = Math.max(hi, one[i], typical[i]); }
  const top = Math.ceil(hi * 2 + 0.2) / 2, H = (top - Math.floor(lo * 2 - 0.2) / 2) * 10;
  const path = (y: Float64Array) => { let d = ""; for (let i = 0; i < len; i++) d += `${i ? "L" : "M"}${((i / fs) * 25).toFixed(2)} ${((top - y[i]) * 10).toFixed(2)}`; return d; };
  const grid: string[] = [], major: string[] = [];
  for (let gx = 0; gx <= W; gx++) (gx % 5 ? grid : major).push(`M${gx} 0V${H}`);
  for (let gy = 0; gy <= H; gy++) (gy % 5 ? grid : major).push(`M0 ${gy}H${W}`);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="tb-svg">
      <rect width={W} height={H} className="ww-paper" />
      <path d={grid.join("")} className="ww-minor" /><path d={major.join("")} className="ww-major" />
      <line x1={(pre / fs) * 25} x2={(pre / fs) * 25} y1={0} y2={H} className="tb-r" />
      <path d={path(typical)} className="tb-typical" />
      <path d={path(one)} className="tb-one" />
    </svg>
  );
}
