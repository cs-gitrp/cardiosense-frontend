"use client";
/** The modelled beat as the See room shows a real one: the living heart and the 3D loop, driven by the generator's
 * true heart vector (no beat detection needed: the playground knows the beat it drew). */
import { useEffect, useMemo, useRef } from "react";
import { advance, createBeatClock } from "@/components/see/clock";
import { useClockTime, useReducedMotion } from "@/components/see/hooks";
import { HeartFigure } from "@/components/see/LivingHeart";
import { VectorLoop } from "@/components/see/VectorLoop";
import { beatVcg, LEADS_12, type PlayParams } from "@/lib/play/generator";
import { heartPlan, summarizeLoop, type BeatTimings, type Lead, type LeadMap, type MedianBeat, type Variant, type Vcg } from "@/lib/see";
import type { Key } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";

/** What the heart animation should show for these settings (what was set, not what the model read). */
export function variantsFor(p: PlayParams): Variant[] {
  const v: Variant[] = [];
  if (p.rhythm === "af") v.push("afib");
  if (p.qrs >= 120 && p.bundle === "right") v.push("crbbb");
  if (p.qrs >= 120 && p.bundle === "left") v.push("clbbb");
  if (p.rhythm !== "af" && p.pr > 200) v.push("avb1");
  return v;
}

export function beatViews(p: PlayParams) {
  const b = beatVcg(p, 250);
  const fs = b.fs;
  const leads: LeadMap = {};
  LEADS_12.forEach((l, j) => { leads[l as Lead] = b.leads[j]; });
  const pre = Math.round((-b.fromMs * fs) / 1000);
  const mb: MedianBeat = { fs, preMs: -b.fromMs, postMs: b.toMs, pre, len: b.x.length, leads, nBeats: 1 };
  const s = b.shape;
  const tOn = s.qrsOff + (s.tOff - s.qrsOff) / 3;
  const timings: BeatTimings = {
    pOn: s.pOn, pOff: s.pOn === null ? null : s.pOn + 100, qrsOn: 0, qrsOff: s.qrsOff, tOn, tOff: s.tOff,
    prMs: s.pOn === null ? null : -s.pOn, qrsMs: s.qrsOff, qtMs: s.tOff, rrMs: 60000 / p.hr,
    source: { pr: s.pOn === null ? "none" : "measured", qrs: "measured", qt: "measured" },
  };
  const vcg: Vcg = { mode: "3d", x: b.x, y: b.y, z: b.z };
  const loop = summarizeLoop(vcg, mb, timings);
  const plan = heartPlan(timings, variantsFor(p), { start: -mb.preMs, end: mb.postMs });
  return { mb, timings, vcg, loop, plan };
}

export function BeatViews({ params, paused }: { params: PlayParams; paused: boolean }) {
  const t = useT();
  const lens = useLens();
  const reduced = useReducedMotion();
  const v = useMemo(() => beatViews(params), [params]);
  const clock = useMemo(() => createBeatClock(-v.mb.preMs, v.mb.postMs, v.timings.qrsOn + 20), [v]);
  const visible = useRef(true);
  const root = useRef<HTMLElement | null>(null);
  const ms = useClockTime(clock);

  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => { visible.current = e.isIntersecting; }, { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // motion explains: the beat plays slowly by itself; still while a slider is held, and for reduced motion
  useEffect(() => {
    if (reduced || paused) return;
    let last = performance.now();
    let id = requestAnimationFrame(function step(now) {
      const dt = Math.min(100, now - last);
      last = now;
      if (visible.current) clock.set(advance(clock.get(), dt, 0.25, clock.start, clock.end));
      id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [clock, reduced, paused]);

  const axis = v.loop.limbAxisDeg ?? params.axis;
  return (
    <section ref={root} className="panel min-w-0 p-5" aria-labelledby="play-beat">
      <h2 id="play-beat" className="font-display text-[15px] font-semibold text-ink">{t("play.loop.title")}</h2>
      <p className="mt-1 text-[13px] text-ink-2">{t(`play.loop.${lens}` as Key)}</p>
      <div className="mt-3 grid gap-4 sm:grid-cols-[minmax(0,200px)_minmax(0,1fr)] sm:items-start">
        <div className="mx-auto w-full max-w-[200px]">
          <HeartFigure plan={v.plan} ms={ms} plain={lens === "me"} label={t("play.loop.heartLabel")} />
        </div>
        <VectorLoop vcg={v.vcg} mb={v.mb} timings={v.timings} loop={v.loop} clock={clock} axisDeg={axis}
          showAxisLabel={lens !== "me"} desc={t("play.loop.loopDesc", { axis: Math.round(axis) })} />
      </div>
    </section>
  );
}
