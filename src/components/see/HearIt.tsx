"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import type { Beat, Rhythm } from "@/lib/see";
import { useT } from "@/lib/i18n/useT";
import { Segmented } from "@/components/ui/Segmented";
import { cn } from "@/lib/utils";

export type SoundSpeed = "0.5" | "1" | "2";
export type BeatKind = "usual" | "early" | "different";

export function beatKind(b: Beat): BeatKind {
  return b.shape === "different" ? "different" : b.early ? "early" : "usual";
}

/** The tone for each kind of beat: usual beats a soft mid note, early ones higher, odd-shaped ones lower and rougher. */
export const TONES: Record<BeatKind, { freq: number; type: OscillatorType }> = {
  usual: { freq: 392, type: "sine" },
  early: { freq: 587, type: "sine" },
  different: { freq: 220, type: "triangle" },
};

const MUTE_KEY = "cs-see-mute";
const LEVEL = 0.22;

type AudioCtor = typeof AudioContext;
function audioCtor(): AudioCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** Schedule one soft tone (8 ms attack, 180 ms decay) at `when` (context seconds). */
export function scheduleTone(ctx: AudioContext, dest: AudioNode, when: number, kind: BeatKind): OscillatorNode {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = TONES[kind].type;
  osc.frequency.setValueAtTime(TONES[kind].freq, when);
  env.gain.setValueAtTime(0.0001, when);
  env.gain.exponentialRampToValueAtTime(1, when + 0.008);
  env.gain.exponentialRampToValueAtTime(0.0001, when + 0.19);
  osc.connect(env);
  env.connect(dest);
  osc.start(when);
  osc.stop(when + 0.2);
  return osc;
}

/** The written description of the rhythm: always shown, and what a screen reader reads. */
export function useRhythmText(r: Rhythm, clinician: boolean): string {
  const t = useT();
  const s = Math.round(r.seconds);
  const n = r.beats.length;
  const parts = [t("see.hear.desc.count", { n, s })];
  const bpm = r.rateBpm ? Math.round(r.rateBpm) : 0;
  if (r.regularity === "too-few") parts.push(t("see.hear.desc.tooFew"));
  else if (r.regularity === "irregular") parts.push(t("see.hear.desc.irregular", { min: (r.rrMin ?? 0).toFixed(2), max: (r.rrMax ?? 0).toFixed(2) }));
  else if (r.regularity === "early-beats") parts.push(r.earlyCount === 1 ? t("see.hear.desc.earlyOne", { bpm }) : t("see.hear.desc.earlyMany", { bpm, k: r.earlyCount }));
  else parts.push(t("see.hear.desc.regular", { bpm }));
  if (r.differentCount === 1) parts.push(t("see.hear.desc.differentOne"));
  else if (r.differentCount > 1) parts.push(t("see.hear.desc.differentMany", { k: r.differentCount }));
  if (clinician && r.rrMedian !== null && r.cv !== null) {
    parts.push(t("see.hear.desc.stats", { rr: Math.round(r.rrMedian * 1000), cv: (r.cv * 100).toFixed(1) }));
  }
  return parts.join(" ");
}

type State = "stopped" | "playing" | "paused";

/** Every beat of the recording as a tone at its own time. Never starts on its own. */
export function HearIt({ rhythm, intro, clinician, reducedMotion }: { rhythm: Rhythm; intro: string; clinician: boolean; reducedMotion: boolean }) {
  const t = useT();
  const description = useRhythmText(rhythm, clinician);
  const [state, setState] = useState<State>("stopped");
  const [speed, setSpeed] = useState<SoundSpeed>("1");
  const [muted, setMuted] = useState(false);
  const [current, setCurrent] = useState(-1);
  const [supported, setSupported] = useState(true);
  const ctxRef = useRef<AudioContext | null>(null);
  const master = useRef<GainNode | null>(null);
  const nodes = useRef<OscillatorNode[]>([]);
  /** Recording seconds already played, and the wall clock (ms) at which playback (re)started. */
  const pos = useRef(0);
  const startedAt = useRef(0);
  const raf = useRef(0);
  const head = useRef<HTMLDivElement | null>(null);
  const seconds = rhythm.seconds;
  const sp = Number(speed);

  useEffect(() => {
    setSupported(audioCtor() !== null);
    try { setMuted(window.localStorage.getItem(MUTE_KEY) === "1"); } catch { /* private mode */ }
  }, []);

  const silence = () => {
    for (const n of nodes.current) { try { n.stop(); } catch { /* already stopped */ } }
    nodes.current = [];
  };

  const now = () => performance.now();
  const position = useCallback(() => pos.current + ((now() - startedAt.current) / 1000) * sp, [sp]);

  const tick = useCallback(() => {
    const p = position();
    if (p >= seconds) {
      cancelAnimationFrame(raf.current);
      silence();
      pos.current = 0;
      setState("stopped");
      setCurrent(-1);
      if (head.current) head.current.style.left = "0%";
      return;
    }
    let k = -1;
    for (let i = 0; i < rhythm.beats.length; i++) if (rhythm.beats[i].t <= p) k = i;
    setCurrent(k);
    if (head.current && !reducedMotion) head.current.style.left = `${(p / seconds) * 100}%`;
    raf.current = requestAnimationFrame(tick);
  }, [position, seconds, rhythm, reducedMotion]);

  const start = useCallback(() => {
    const from = pos.current;
    startedAt.current = now();
    const Ctor = audioCtor();
    if (Ctor && !muted) {
      if (!ctxRef.current) {
        ctxRef.current = new Ctor();
        master.current = ctxRef.current.createGain();
        master.current.connect(ctxRef.current.destination);
      }
      const ctx = ctxRef.current;
      void ctx.resume?.();
      (master.current as GainNode).gain.value = LEVEL;
      const t0 = ctx.currentTime + 0.05;
      nodes.current = rhythm.beats
        .filter((b) => b.t >= from)
        .map((b) => scheduleTone(ctx, master.current as GainNode, t0 + (b.t - from) / sp, beatKind(b)));
    }
    setState("playing");
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(tick);
  }, [muted, rhythm, sp, tick]);

  const pause = useCallback(() => {
    pos.current = Math.min(seconds, position());
    silence();
    cancelAnimationFrame(raf.current);
    setState("paused");
  }, [position, seconds]);

  // a speed or mute change while playing restarts from where it is
  const restart = useRef(false);
  useEffect(() => {
    if (restart.current) { restart.current = false; start(); }
  }, [start]);
  const changeWhilePlaying = (fn: () => void) => {
    if (state === "playing") { pause(); restart.current = true; }
    fn();
  };

  useEffect(() => () => {
    cancelAnimationFrame(raf.current);
    silence();
    void ctxRef.current?.close?.();
  }, []);

  const toggleMute = () => changeWhilePlaying(() => {
    const m = !muted;
    setMuted(m);
    try { window.localStorage.setItem(MUTE_KEY, m ? "1" : "0"); } catch { /* private mode */ }
  });

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-2">{intro}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-primary" onClick={() => (state === "playing" ? pause() : start())}>
          {state === "playing" ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          {state === "playing" ? t("see.hear.pause") : state === "paused" ? t("see.hear.resume") : t("see.hear.play")}
        </button>
        <Segmented<SoundSpeed>
          label={t("see.hear.speed")}
          size="sm"
          value={speed}
          onChange={(v) => changeWhilePlaying(() => setSpeed(v))}
          options={[{ value: "0.5", label: "0.5×" }, { value: "1", label: "1×" }, { value: "2", label: "2×" }]}
        />
        <button type="button" className="btn-secondary" onClick={toggleMute} aria-pressed={muted}>
          {muted ? <VolumeX size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
          {muted ? t("see.hear.unmute") : t("see.hear.mute")}
        </button>
      </div>
      {!supported && <p className="text-sm text-ink-3">{t("see.hear.noAudio")}</p>}
      {supported && muted && <p className="text-sm text-ink-3">{t("see.hear.muted")}</p>}

      <div className="relative h-12 rounded-[10px] border border-line bg-surface-2" role="list" aria-label={t("see.hear.beatsLabel", { s: Math.round(seconds) })}>
        {rhythm.beats.map((b, i) => {
          const kind = beatKind(b);
          const label = t(kind === "early" ? "see.hear.beatEarly" : kind === "different" ? "see.hear.beatDifferent" : "see.hear.beat",
            { i: i + 1, t: b.t.toFixed(2) });
          return (
            <span
              key={i}
              role="listitem"
              aria-label={label}
              data-kind={kind}
              data-on={i === current ? "true" : undefined}
              className={cn(
                "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-transform",
                kind === "usual" && "h-3 w-3 rounded-full bg-[color:var(--ink-2)]",
                kind === "early" && "h-3 w-3 rotate-45 bg-[color:var(--heart)]",
                kind === "different" && "h-3.5 w-3.5 border-2 border-[color:var(--ink)] bg-surface",
                i === current && (reducedMotion ? "outline outline-2 outline-offset-2 outline-[color:var(--heart)]" : "scale-150"),
              )}
              style={{ left: `${(b.t / seconds) * 100}%` }}
            />
          );
        })}
        {!reducedMotion && (
          <div ref={head} aria-hidden className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-[color:var(--heart)]"
            style={{ left: "0%", opacity: state === "stopped" ? 0 : 1 }} />
        )}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2" aria-hidden>
        <li className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-full bg-[color:var(--ink-2)]" />{t("see.hear.legendUsual")}</li>
        <li className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rotate-45 bg-[color:var(--heart)]" />{t("see.hear.legendEarly")}</li>
        <li className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 border-2 border-[color:var(--ink)]" />{t("see.hear.legendDifferent")}</li>
      </ul>
      <p className="text-sm text-ink" data-testid="rhythm-description">{description}</p>
    </div>
  );
}
