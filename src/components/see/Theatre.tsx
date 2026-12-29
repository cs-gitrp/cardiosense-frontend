"use client";
/** A dark theatre for one heart. It beats at the moments this person's heart really did: the pen runs along the whole
 *  recording at its own speed, and the drawn heart follows every beat it meets, early ones early and uneven ones uneven.
 *  Sound is off until asked for. */
import "./theatre.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { heartPlan, phaseAt, type Phase, type SeeData } from "@/lib/see";
import { HeartStage, beatApart } from "@/components/heart/HeartStage";
import type { Beat as Drawn } from "@/components/home/beat";
import { Segmented } from "@/components/ui/Segmented";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";
import { createBeatClock } from "./clock";
import { createHeartVoice, s2After, type HeartVoice } from "@/lib/sound/heartSound";
import { beatKind, useRhythmText } from "./HearIt";
import { cssVar, useReducedMotion } from "./hooks";
import { crossingWords, drawLadder, signalsOf } from "./ladder";

type Ok = Extract<SeeData, { ok: true }>;
type Speed = "1" | "0.5" | "0.25";
type View = "both" | "heart" | "loop";
/** Early beats sound a little higher, odd-shaped ones deeper, so an uneven rhythm can be heard. */
const PITCH = { usual: 1, early: 1.25, different: 0.78 };

export function Theatre({ see, name, bpm, title, children, chooser, mid = false }: {
  see: Ok; name: string; bpm: number | null; title: React.ReactNode; /** under the title */ children?: React.ReactNode; chooser?: React.ReactNode; /** inside a page, not at its top */ mid?: boolean;
}) {
  const t = useT(), lens = useLens(), reduced = useReducedMotion();
  const [playing, setPlaying] = useState(false), [speed, setSpeed] = useState<Speed>("1"), [view, setView] = useState<View>("both"), [sound, setSound] = useState(false);
  const { rhythm, mb, timings, plan: usual, variants } = see, secs = rhythm.seconds;
  const clock = useMemo(() => createBeatClock(-mb.preMs, mb.postMs, 0), [mb]);
  const early = useMemo(() => heartPlan(timings, variants, { start: -mb.preMs, end: mb.postMs }, "early"), [timings, variants, mb]);
  const now = useRef(rhythm.beats[1]?.t ?? rhythm.beats[0]?.t ?? 0), plan = useRef(usual);
  const box = useRef<HTMLElement>(null), strip = useRef<HTMLCanvasElement>(null), range = useRef<HTMLInputElement>(null), word = useRef<HTMLParagraphElement>(null), beatNo = useRef<HTMLSpanElement>(null);
  const audio = useRef<HeartVoice | null>(null);
  // second-degree block: each signal timed on its own, and the ladder under the trace
  const signals = useMemo(() => (see.atria ? signalsOf(see, see.atria) : null), [see]), took = useRef<HTMLElement>(null), tookSay = useRef<HTMLSpanElement>(null), rungs = useRef<HTMLParagraphElement>(null), apart = useRef<Drawn | null>(null);
  // a phase lasts a tenth of a second at real speed: too fast to read, so then the rhythm is described instead
  const named = !playing || speed !== "1", rhythmText = useRhythmText(rhythm, lens === "clinician");
  const live = useRef({ sound, speed: 1, named });
  live.current = { sound, speed: Number(speed), named };

  useEffect(() => { if (!reduced) setPlaying(true); }, [reduced, see]);
  useEffect(() => () => { audio.current?.close(); audio.current = null; }, []);

  const phaseText = useCallback((p: Phase, quiver: boolean) => t(`see.phase.${lens === "me" ? "me" : "learner"}.${quiver && (p === "rest" || p === "pause" || p === "atria") ? "quiver" : p}` as Key), [t, lens]);

  /** Put everything at `at` seconds into the recording. */
  const place = useCallback((at: number) => {
    const T = ((at % secs) + secs) % secs, pre = mb.preMs / 1000;
    let k = -1;
    for (let i = 0; i < rhythm.beats.length; i++) if (rhythm.beats[i].t - pre <= T) k = i; else break;
    const b = rhythm.beats[Math.max(0, k)], ms = b ? (T - b.t) * 1000 : mb.postMs, odd = b?.shape === "different" && !variants.includes("paced");
    plan.current = odd ? early : usual;
    clock.set(Math.max(clock.start, Math.min(clock.end, ms)));
    if (signals) {
      const up = [...signals.list].reverse().find((x) => x.on <= T), low = [...rhythm.beats].reverse().find((x) => x.t - 0.06 <= T);
      apart.current = beatApart(see, up ? { ms: (T - up.r) * 1000, plan: up.plan, t: up.t } : null, low ? { ms: (T - low.t) * 1000, plan: usual } : null);
      // the stopwatch: it runs while the signal is on its way, and stops when the beat begins, or never does
      const run = up ? (T - up.on) * 1000 : 0, say = !up ? "" : up.ms !== null ? `${Math.round(Math.min(run, up.ms))} ms` : run < signals.longest ? `${Math.round(run)} ms` : "No beat";
      const what = say === "No beat" ? "this signal stopped at the gate" : "from the upper chambers to the lower ones";
      if (tookSay.current && tookSay.current.textContent !== what) tookSay.current.textContent = what;
      if (took.current) { if (took.current.textContent !== say) took.current.textContent = say; took.current.toggleAttribute("data-lost", say === "No beat"); took.current.toggleAttribute("data-run", !!up && run < (up.ms ?? signals.longest)); }
    }
    const p = phaseAt(timings, ms, plan.current.atria), said = odd && (p === "atria" || p === "pause") ? "rest" : p;
    const text = phaseText(said, usual.atria !== "sinus");
    if (live.current.named && word.current && word.current.textContent !== text) word.current.textContent = text;
    if (beatNo.current) beatNo.current.textContent = `${T.toFixed(1)} s`;
    if (range.current) range.current.value = String(Math.round(T * 100));
    return T;
  }, [secs, mb, rhythm, variants, early, usual, clock, timings, phaseText, signals, see]);

  // the whole recording along the foot of the stage, at one scale in both directions (as on ECG paper)
  const drawStrip = useCallback((T: number) => {
    const cv = strip.current, ctx = cv?.getContext("2d"); if (!cv || !ctx) return;
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1); if (!w) return;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const y = see.set.leads[see.stripLead]!, fs = see.set.fs, names = rungs.current, gut = signals && names && getComputedStyle(names).display !== "none" ? names.offsetLeft + names.offsetWidth + 30 : 0, pps = Math.max(92, (w - gut) / secs), mv = (pps / 25) * 10, off = gut ? -gut : Math.max(0, Math.min(T * pps - w * 0.55, secs * pps - w)), y0 = h * (signals ? 0.34 : 0.62);
    const X = (i: number) => (i / fs) * pps - off, Y = (i: number) => y0 - (Number.isFinite(y[i]) ? y[i] : 0) * mv, step = Math.max(1, Math.floor(fs / pps / 1.5));
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, w, h); ctx.lineJoin = "round";
    const a = Math.max(0, Math.floor((off / pps) * fs)), z = Math.min(y.length - 1, Math.ceil(((off + w) / pps) * fs)), head = Math.min(z, Math.round(T * fs));
    const run = (from: number, to: number) => { ctx.beginPath(); for (let i = from; i <= to; i += step) { if (i === from) ctx.moveTo(X(i), Y(i)); else ctx.lineTo(X(i), Y(i)); } ctx.stroke(); };
    ctx.strokeStyle = cssVar(cv, "--ink", "#f2e6da"); ctx.lineWidth = 1.4; ctx.globalAlpha = 0.34; run(a, z); ctx.globalAlpha = 1; ctx.lineWidth = 2; run(a, head);
    ctx.fillStyle = cssVar(cv, "--pen", "#ff6a4a"); ctx.beginPath(); ctx.arc(X(head), Y(head), 5.5, 0, 7); ctx.fill();
    if (signals) drawLadder(ctx, signals, { top: h * 0.53, bottom: h * 0.9, left: gut, right: w, X: (s) => s * pps - off, T, times: true, look: { ink: cssVar(cv, "--ink", "#f2e6da"), accent: cssVar(cv, "--pen", "#ff6a4a"), font: `500 15px ${cssVar(cv, "--font-hm", "monospace")}` } });
  }, [see, secs, signals]);

  useEffect(() => { if (named) place(now.current); }, [named, place]);
  useEffect(() => {
    drawStrip(place(now.current));
    const again = () => drawStrip(now.current);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(again);
    if (strip.current) ro?.observe(strip.current);
    if (!playing) return () => ro?.disconnect();
    let raf = 0, last = performance.now(), seen = true;
    const step = (t1: number) => {
      raf = 0;
      const dt = Math.min(0.06, (t1 - last) / 1000) * live.current.speed, was = now.current, T = was + dt;
      last = t1;
      if (live.current.sound && audio.current) for (const b of rhythm.beats) if (b.t > was && b.t <= T) audio.current.beat({ s2: s2After(rhythm.rateBpm ?? 70) / live.current.speed, pitch: PITCH[beatKind(b)] });
      now.current = T >= secs ? T - secs : T;
      drawStrip(place(now.current));
      if (seen) raf = requestAnimationFrame(step);
    };
    const go = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };
    const io = typeof IntersectionObserver === "undefined" || !box.current ? null : new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) go(); });
    if (io) io.observe(box.current!); else go();
    return () => { cancelAnimationFrame(raf); io?.disconnect(); ro?.disconnect(); };
  }, [playing, place, drawStrip, rhythm, secs]);

  const toggleSound = () => {
    if (!sound && !audio.current) audio.current = createHeartVoice();
    if (!audio.current) return;
    audio.current.resume();
    setSound((s) => !s);
  };

  return (
    <section ref={box} className={cn("stage night bleed", mid ? "stage-mid" : "night-under", signals && "stage-signals")} aria-label={name}>
      <HeartStage data={see} clock={clock} size={1.12} loop={view !== "heart"} heart={view === "loop" ? 0.1 : 1} planAt={() => plan.current} beatAt={signals ? () => apart.current ?? beatApart(see, null, null) : undefined}
        label={`${t("see.heart.label")} ${name}. Drag or use the arrow keys to turn it.`} />
      <div className="stage-in">
        <div className="stage-say">{title}{children}</div>
        {chooser && <div className="stage-who">{chooser}</div>}
        <div className="stage-foot">
          <div className="stage-now">
            {signals ? (
              <>
                <p className="stage-took" aria-hidden><b ref={took} /><span ref={tookSay} /></p>
                <ol className="sr-only">{signals.list.map((x, i) => <li key={i}>{crossingWords(x, i)}</li>)}</ol>
                <p className="stage-bpm"><b>{signals.upper}</b> signals a minute from the upper chambers, <b>{signals.lower}</b> beats from the lower ones</p>
              </>
            ) : named ? <p key="phase" className="stage-phase" ref={word} aria-hidden /> : <p key="rhythm" className="stage-phase">{rhythmText}</p>}
            {!signals && named && bpm ? <p className="stage-bpm"><b>{Math.round(bpm)}</b> beats a minute</p> : null}
          </div>
          <div className="stage-bar">
            <button type="button" className="btn-secondary" aria-pressed={playing} onClick={() => setPlaying((p) => !p)}>
              {playing ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />} {playing ? "Pause the heart" : "Play the heart"}
            </button>
            <button type="button" className="btn-secondary" aria-pressed={sound} onClick={toggleSound}>
              {sound ? <Volume2 size={15} aria-hidden /> : <VolumeX size={15} aria-hidden />} {sound ? "Sound on" : "Sound off"}
            </button>
            <Segmented<Speed> label="Speed" size="sm" value={speed} onChange={setSpeed} options={[{ value: "0.25", label: "¼×" }, { value: "0.5", label: "½×" }, { value: "1", label: "1×" }]} />
            <Segmented<View> label="What to draw" size="sm" value={view} onChange={setView} options={[{ value: "both", label: "Both" }, { value: "heart", label: "Heart" }, { value: "loop", label: "Loop" }]} />
          </div>
        </div>
      </div>
      <div className="stage-strip" data-trace>
        <canvas ref={strip} aria-hidden />
        {signals && <p ref={rungs} className="stage-rungs" aria-hidden><span>Upper chambers</span><span>The way through</span><span>Lower chambers</span></p>}
        {signals && <p className="stage-key" aria-hidden>Top row: the upper chambers call. Slanted line: the way through, and how many milliseconds it took. Bottom row: the lower chambers beat.</p>}
        <input ref={range} type="range" min={0} max={Math.floor(secs * 100) - 1} step={5} defaultValue={0} aria-label="Moment in the recording" aria-valuetext="0.0 seconds"
          onFocus={(e) => e.target.setAttribute("aria-valuetext", `${now.current.toFixed(1)} seconds`)}
          onChange={(e) => { setPlaying(false); now.current = Number(e.target.value) / 100; e.target.setAttribute("aria-valuetext", `${now.current.toFixed(1)} seconds`); drawStrip(place(now.current)); }} />
        <p className="stage-at" aria-hidden><span ref={beatNo} /> of {secs.toFixed(0)} s, lead {see.stripLead}</p>
      </div>
    </section>
  );
}
