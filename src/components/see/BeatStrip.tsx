"use client";
import { useMemo } from "react";
import { Pause, Play } from "lucide-react";
import type { BeatTimings, Lead, MedianBeat } from "@/lib/see";
import { useT } from "@/lib/i18n/useT";
import { Segmented } from "@/components/ui/Segmented";
import type { BeatClock } from "./clock";
import { useClockTime } from "./hooks";

const W = 600;
const H = 150;
const PAD = 14;

export type BeatSpeed = "0.25" | "0.5" | "1";

/** The typical beat in one lead, with P, QRS and T shaded, a cursor and a scrubber that drive the shared clock. */
export function BeatStrip({ mb, timings, lead, clock, phaseText, playing, onPlay, speed, onSpeed, caption }: {
  mb: MedianBeat;
  timings: BeatTimings;
  lead: Lead;
  clock: BeatClock;
  phaseText: (ms: number) => string;
  playing: boolean;
  onPlay: (play: boolean) => void;
  speed: BeatSpeed;
  onSpeed: (s: BeatSpeed) => void;
  caption: string;
}) {
  const t = useT();
  const ms = useClockTime(clock);
  const x = (v: number) => PAD + ((v - clock.start) / (clock.end - clock.start)) * (W - 2 * PAD);

  const { path, bands } = useMemo(() => {
    const y = mb.leads[lead] as Float64Array;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < y.length; i++) { lo = Math.min(lo, y[i]); hi = Math.max(hi, y[i]); }
    const span = hi - lo || 1;
    const step = Math.max(1, Math.floor(y.length / 600));
    let d = "";
    for (let i = 0; i < y.length; i += step) {
      const tm = ((i - mb.pre) / mb.fs) * 1000;
      d += `${i ? "L" : "M"}${x(tm).toFixed(1)} ${(H - PAD - ((y[i] - lo) / span) * (H - 2 * PAD - 12)).toFixed(1)}`;
    }
    const b: { k: string; from: number; to: number }[] = [];
    if (timings.pOn !== null && timings.pOff !== null) b.push({ k: "P", from: timings.pOn, to: timings.pOff });
    b.push({ k: "QRS", from: timings.qrsOn, to: timings.qrsOff });
    b.push({ k: "T", from: timings.tOn, to: timings.tOff });
    return { path: d, bands: b };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mb, lead, timings, clock]);

  const svg = useMemo(() => (
    <>
      {bands.map((b) => (
        <g key={b.k}>
          <rect x={x(b.from)} y={4} width={Math.max(1, x(b.to) - x(b.from))} height={H - 8} rx={4}
            fill={b.k === "QRS" ? "var(--heart-soft)" : "var(--surface-2)"} />
          <text x={(x(b.from) + x(b.to)) / 2} y={16} textAnchor="middle" className="fill-[color:var(--ink-3)]"
            style={{ font: "600 11px var(--font-mono), monospace" }}>{b.k}</text>
        </g>
      ))}
      <path d={path} fill="none" stroke="var(--trace)" strokeWidth={1.6} strokeLinejoin="round" />
    </>
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [path, bands]);

  const round = Math.round(ms);
  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={caption}>
        {svg}
        <line x1={x(ms)} x2={x(ms)} y1={4} y2={H - 4} stroke="var(--heart)" strokeWidth={2} />
      </svg>
      <input
        type="range"
        className="w-full accent-[color:var(--heart)]"
        min={Math.ceil(clock.start)}
        max={Math.floor(clock.end)}
        step={2}
        value={round}
        aria-label={t("see.beat.scrub")}
        aria-valuetext={t("see.beat.valueText", { ms: round, phase: phaseText(ms) })}
        onChange={(e) => { onPlay(false); clock.set(Number(e.target.value)); }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn-secondary" onClick={() => onPlay(!playing)} aria-pressed={playing}>
          {playing ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
          {playing ? t("see.beat.pause") : t("see.beat.play")}
        </button>
        <Segmented<BeatSpeed>
          label={t("see.beat.speed")}
          size="sm"
          value={speed}
          onChange={onSpeed}
          options={[{ value: "0.25", label: "¼×" }, { value: "0.5", label: "½×" }, { value: "1", label: "1×" }]}
        />
        <span className="text-xs text-ink-3">
          {speed === "1" ? t("see.beat.realNote") : t("see.beat.slowNote", { x: speed === "0.25" ? 4 : 2 })}
        </span>
      </div>
      <p className="min-h-[1.5rem] text-sm text-ink" aria-hidden>
        <span className="label-mono mr-2 tabular">{round} ms</span>
        {phaseText(ms)}
      </p>
    </div>
  );
}
