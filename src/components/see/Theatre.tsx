"use client";
/** A dark theatre for one heart. It beats at the moments this person's heart really did: the pen runs along the whole
 *  recording at its own speed, and the drawn heart follows every beat it meets, early ones early and uneven ones uneven.
 *  Sound is off until asked for. */
import "./theatre.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { heartPlan, phaseAt, type Phase, type SeeData } from "@/lib/see";
import { HeartStage } from "@/components/heart/HeartStage";
import { Segmented } from "@/components/ui/Segmented";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLens } from "@/lib/prefs/useLens";
import { createBeatClock } from "./clock";
import { beatKind, scheduleTone, useRhythmText } from "./HearIt";
import { cssVar, useReducedMotion } from "./hooks";

type Ok = Extract<SeeData, { ok: true }>;
type Speed = "1" | "0.5" | "0.25";
type View = "both" | "heart" | "loop";

export function Theatre({ see, name, bpm, title, children, chooser }: {
  see: Ok; name: string; bpm: number | null; title: React.ReactNode; /** under the title */ children?: React.ReactNode; chooser?: React.ReactNode;
}) {
  const t = useT(), lens = useLens(), reduced = useReducedMotion();
  const [playing, setPlaying] = useState(false), [speed, setSpeed] = useState<Speed>("1"), [view, setView] = useState<View>("both"), [sound, setSound] = useState(false);
  const { rhythm, mb, timings, plan: usual, variants } = see, secs = rhythm.seconds;
  const clock = useMemo(() => createBeatClock(-mb.preMs, mb.postMs, 0), [mb]);
  const early = useMemo(() => heartPlan(timings, variants, { start: -mb.preMs, end: mb.postMs }, "early"), [timings, variants, mb]);
  const now = useRef(rhythm.beats[1]?.t ?? rhythm.beats[0]?.t ?? 0), plan = useRef(usual);
  const box = useRef<HTMLElement>(null), strip = useRef<HTMLCanvasElement>(null), range = useRef<HTMLInputElement>(null), word = useRef<HTMLParagraphElement>(null), beatNo = useRef<HTMLSpanElement>(null);
  const audio = useRef<{ ctx: AudioContext; out: GainNode } | null>(null);
  // a phase lasts a tenth of a second at real speed: too fast to read, so then the rhythm is described instead
  const named = !playing || speed !== "1", rhythmText = useRhythmText(rhythm, lens === "clinician");
  const live = useRef({ sound, speed: 1, named });
  live.current = { sound, speed: Number(speed), named };

  useEffect(() => { if (!reduced) setPlaying(true); }, [reduced, see]);
  useEffect(() => () => { void audio.current?.ctx.close(); audio.current = null; }, []);

  const phaseText = useCallback((p: Phase, quiver: boolean) => t(`see.phase.${lens === "me" ? "me" : "learner"}.${quiver && (p === "rest" || p === "pause" || p === "atria") ? "quiver" : p}` as Key), [t, lens]);

  /** Put everything at `at` seconds into the recording. */
  const place = useCallback((at: number) => {
    const T = ((at % secs) + secs) % secs, pre = mb.preMs / 1000;
    let k = -1;
    for (let i = 0; i < rhythm.beats.length; i++) if (rhythm.beats[i].t - pre <= T) k = i; else break;
    const b = rhythm.beats[Math.max(0, k)], ms = b ? (T - b.t) * 1000 : mb.postMs, odd = b?.shape === "different" && !variants.includes("paced");
    plan.current = odd ? early : usual;
    clock.set(Math.max(clock.start, Math.min(clock.end, ms)));
    const p = phaseAt(timings, ms, plan.current.atria), said = odd && (p === "atria" || p === "pause") ? "rest" : p;
    const text = phaseText(said, usual.atria !== "sinus");
    if (live.current.named && word.current && word.current.textContent !== text) word.current.textContent = text;
    if (beatNo.current) beatNo.current.textContent = `${T.toFixed(1)} s`;
    if (range.current) range.current.value = String(Math.round(T * 100));
    return T;
  }, [secs, mb, rhythm, variants, early, usual, clock, timings, phaseText]);

  // the whole recording along the foot of the stage, at one scale in both directions (as on ECG paper)
  const drawStrip = useCallback((T: number) => {
    const cv = strip.current, ctx = cv?.getContext("2d"); if (!cv || !ctx) return;
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1); if (!w) return;
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const y = see.set.leads[see.stripLead]!, fs = see.set.fs, pps = Math.max(92, w / secs), mv = (pps / 25) * 10, off = Math.max(0, Math.min(T * pps - w * 0.55, secs * pps - w)), y0 = h * 0.62;
    const X = (i: number) => (i / fs) * pps - off, Y = (i: number) => y0 - (Number.isFinite(y[i]) ? y[i] : 0) * mv, step = Math.max(1, Math.floor(fs / pps / 1.5));
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, w, h); ctx.lineJoin = "round";
    const a = Math.max(0, Math.floor((off / pps) * fs)), z = Math.min(y.length - 1, Math.ceil(((off + w) / pps) * fs)), head = Math.min(z, Math.round(T * fs));
    const run = (from: number, to: number) => { ctx.beginPath(); for (let i = from; i <= to; i += step) { if (i === from) ctx.moveTo(X(i), Y(i)); else ctx.lineTo(X(i), Y(i)); } ctx.stroke(); };
    ctx.strokeStyle = cssVar(cv, "--ink", "#f2e6da"); ctx.lineWidth = 1.4; ctx.globalAlpha = 0.34; run(a, z); ctx.globalAlpha = 1; ctx.lineWidth = 2; run(a, head);
    ctx.fillStyle = cssVar(cv, "--pen", "#ff6a4a"); ctx.beginPath(); ctx.arc(X(head), Y(head), 5.5, 0, 7); ctx.fill();
  }, [see, secs]);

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
      if (live.current.sound && audio.current) for (const b of rhythm.beats) if (b.t > was && b.t <= T) scheduleTone(audio.current.ctx, audio.current.out, audio.current.ctx.currentTime, beatKind(b));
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
    if (!sound && !audio.current) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor(), out = ctx.createGain();
      out.gain.value = 0.22; out.connect(ctx.destination);
      audio.current = { ctx, out };
    }
    void audio.current?.ctx.resume();
    setSound((s) => !s);
  };

  return (
    <section ref={box} className="stage night night-under bleed" aria-label={name}>
      <HeartStage data={see} clock={clock} size={1.12} loop={view !== "heart"} heart={view === "loop" ? 0.1 : 1} planAt={() => plan.current}
        label={`${t("see.heart.label")} ${name}. Drag or use the arrow keys to turn it.`} />
      <div className="stage-in">
        <div className="stage-say">{title}{children}</div>
        {chooser && <div className="stage-who">{chooser}</div>}
        <div className="stage-foot">
          <div className="stage-now">
            {named ? <p key="phase" className="stage-phase" ref={word} aria-hidden /> : <p key="rhythm" className="stage-phase">{rhythmText}</p>}
            {named && bpm ? <p className="stage-bpm"><b>{Math.round(bpm)}</b> beats a minute</p> : null}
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
      <div className="stage-strip">
        <canvas ref={strip} aria-hidden />
        <input ref={range} type="range" min={0} max={Math.floor(secs * 100) - 1} step={5} defaultValue={0} aria-label="Moment in the recording"
          onChange={(e) => { setPlaying(false); now.current = Number(e.target.value) / 100; e.target.setAttribute("aria-valuetext", `${now.current.toFixed(1)} seconds`); drawStrip(place(now.current)); }} />
        <p aria-hidden><span ref={beatNo} /> of {secs.toFixed(0)} s, lead {see.stripLead}</p>
      </div>
    </section>
  );
}
