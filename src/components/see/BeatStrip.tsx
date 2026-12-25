"use client";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { sampleAt, type BeatTimings, type Lead, type MedianBeat } from "@/lib/see";
import { useT } from "@/lib/i18n/useT";
import { Segmented } from "@/components/ui/Segmented";
import type { BeatClock } from "./clock";
import { useClockTime } from "./hooks";

export type BeatSpeed = "0.25" | "0.5" | "1";
/** The intervals drawn as brackets on the beat itself. */
export type BeatPart = "pr" | "qrs" | "qt";

/** The typical beat, large, with its intervals drawn on it the way a reader measures them: PR and QRS under the trace,
 *  QT under those. Drag anywhere on it (or use the arrow keys) to move through the beat; everything else follows. */
export function BeatStrip({ mb, timings, lead, clock, phaseText, playing, onPlay, speed, onSpeed, caption, hot = null, onHot }: {
  mb: MedianBeat; timings: BeatTimings; lead: Lead; clock: BeatClock; phaseText: (ms: number) => string;
  playing: boolean; onPlay: (play: boolean) => void; speed: BeatSpeed; onSpeed: (s: BeatSpeed) => void; caption: string;
  hot?: BeatPart | null; onHot?: (p: BeatPart | null) => void;
}) {
  const t = useT(), ms = useClockTime(clock), clip = useId().replace(/:/g, "");
  // drawn in real pixels, so the beat keeps a readable height from phone to wide screen
  const box = useRef<HTMLDivElement | null>(null);
  const [W, setW] = useState(900);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const small = W < 620, H = small ? 270 : 380, top = 34, bottom = H - 104, span = clock.end - clock.start;
  const x = (v: number) => ((v - clock.start) / span) * W;

  const geo = useMemo(() => {
    const y = mb.leads[lead] as Float64Array;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < y.length; i++) { lo = Math.min(lo, y[i]); hi = Math.max(hi, y[i]); }
    const k = (bottom - top) / (hi - lo || 1), yy = (v: number) => bottom - (v - lo) * k, step = Math.max(1, Math.floor(y.length / W));
    let d = "";
    for (let i = 0; i < y.length; i += step) d += `${i ? "L" : "M"}${x(((i - mb.pre) / mb.fs) * 1000).toFixed(1)} ${yy(y[i]).toFixed(1)}`;
    let fine = "", bold = "";   // time paper: a thin line every 40 ms, a stronger one every 200 ms, counted from the R peak
    for (let v = Math.ceil(clock.start / 40) * 40; v <= clock.end; v += 40) { const p = `M${x(v).toFixed(1)} 0V${H - 92}`; if (v % 200 === 0) bold += p; else fine += p; }
    const names: { k: string; at: number; y: number }[] = [];
    const peak = (a: number, b: number) => { let m = Infinity; for (let i = sampleAt(mb, a); i <= sampleAt(mb, b); i++) m = Math.min(m, yy(y[i])); return m; };
    if (timings.pOn !== null && timings.pOff !== null) names.push({ k: "P", at: (timings.pOn + timings.pOff) / 2, y: peak(timings.pOn, timings.pOff) - 14 });
    names.push({ k: "T", at: (timings.tOn + timings.tOff) / 2 + 20, y: peak(timings.tOn, timings.tOff) - 14 });
    return { d, fine, bold, names, yAt: (m: number) => yy(y[sampleAt(mb, m)]) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mb, lead, timings, clock, W, H]);

  const brackets = useMemo(() => {
    const b: { k: BeatPart; from: number; to: number; y: number; v: number; est: boolean }[] = [];
    if (timings.pOn !== null && timings.prMs !== null) b.push({ k: "pr", from: timings.pOn, to: timings.qrsOn, y: H - 74, v: timings.prMs, est: timings.source.pr !== "measured" });
    b.push({ k: "qrs", from: timings.qrsOn, to: timings.qrsOff, y: H - 74, v: timings.qrsMs, est: timings.source.qrs !== "measured" });
    b.push({ k: "qt", from: timings.qrsOn, to: timings.tOff, y: H - 28, v: timings.qtMs, est: timings.source.qt !== "measured" });
    return b;
  }, [timings, H]);

  const round = Math.round(ms), px = x(ms), py = geo.yAt(ms);
  return (
    <div>
      <div ref={box} className="beat" data-hot={hot ?? undefined} data-trace>
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={caption}>
          <defs><clipPath id={clip}><rect x="0" y="0" width={Math.max(0, px)} height={H} /></clipPath></defs>
          <path d={geo.fine} className="beat-fine" /><path d={geo.bold} className="beat-bold" />
          {brackets.map((b) => <rect key={b.k} className="beat-zone" data-k={b.k} x={x(b.from)} y={0} width={Math.max(1, x(b.to) - x(b.from))} height={H - 92} />)}
          <path d={geo.d} className="beat-line" />
          <path d={geo.d} className="beat-run" clipPath={`url(#${clip})`} />
          {geo.names.map((n) => <text key={n.k} x={x(n.at)} y={Math.max(16, n.y)} textAnchor="middle" className="beat-name">{n.k}</text>)}
          {brackets.map((b) => {
            const a = Math.max(0.8, x(b.from)), z = Math.min(W - 0.8, x(b.to)), room = z - a > 92;
            return (
              <g key={b.k} className="beat-bracket" data-k={b.k} onPointerEnter={() => onHot?.(b.k)} onPointerLeave={() => onHot?.(null)}>
                <path d={`M${a} ${b.y - 8}V${b.y + 8}M${z} ${b.y - 8}V${b.y + 8}M${a} ${b.y}H${z}`} strokeDasharray={b.est ? "3 4" : undefined} />
                <text x={(a + z) / 2} y={b.y + 21} textAnchor="middle">{room ? `${b.k.toUpperCase()} ${Math.round(b.v)} ms` : b.k.toUpperCase()}</text>
              </g>
            );
          })}
          <line x1={px} x2={px} y1={0} y2={H - 92} className="beat-now" />
          <circle cx={px} cy={py} r={6.5} className="beat-dot" />
        </svg>
        <input type="range" min={Math.ceil(clock.start)} max={Math.floor(clock.end)} step={2} value={round} aria-label={t("see.beat.scrub")}
          aria-valuetext={t("see.beat.valueText", { ms: round, phase: phaseText(ms) })} onChange={(e) => { onPlay(false); clock.set(Number(e.target.value)); }} />
      </div>
      <div className="beat-bar">
        <p className="beat-phase" aria-hidden><span className="font-mono">{round > 0 ? `+${round}` : round} ms</span> {phaseText(ms)}</p>
        <button type="button" className="btn-secondary" onClick={() => onPlay(!playing)} aria-pressed={playing}>
          {playing ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />} {playing ? t("see.beat.pause") : t("see.beat.play")}
        </button>
        <Segmented<BeatSpeed> label={t("see.beat.speed")} size="sm" value={speed} onChange={onSpeed}
          options={[{ value: "0.25", label: "¼×" }, { value: "0.5", label: "½×" }, { value: "1", label: "1×" }]} />
        <span className="beat-slow">{speed === "1" ? t("see.beat.realNote") : t("see.beat.slowNote", { x: speed === "0.25" ? 4 : 2 })}</span>
      </div>
    </div>
  );
}
