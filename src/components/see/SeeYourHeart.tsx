"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Analysis } from "@/lib/cardiosense/types";
import {
  VARIANT_OF,
  axisBand,
  buildSee,
  heartPlan,
  phaseAt,
  stillFrames,
  type HeartPlan,
  type Phase,
  type Scene,
  type Variant,
  type BeatTimings,
} from "@/lib/see";
import type { Key } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import "./see.css";
import { BeatStrip, type BeatPart, type BeatSpeed } from "./BeatStrip";
import { advance, createBeatClock, type BeatClock } from "./clock";
import { HearIt } from "./HearIt";
import { useClockTime, useReducedMotion } from "./hooks";
import { HeartFigure } from "./LivingHeart";
import { LadderStrip } from "./LadderStrip";
import { VectorLoop } from "./VectorLoop";

type Analysisish = Pick<Analysis, "display" | "measurements"> & { diagnosis?: Analysis["diagnosis"] };

function Card({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  return (
    <section className="see-part" aria-labelledby={id}>
      <h3 id={id} className="display-m">{title}</h3>
      {children}
    </section>
  );
}

/** The See tools for one reading: the typical beat, the living heart, the 3D loop and the sound. */
export function SeeYourHeart({ analysis, headingLevel = 2, showTitle = true, measures }: {
  analysis: Analysisish;
  headingLevel?: 2 | 3;
  /** Off where the page title already says "See your heart" (the heading stays for screen readers). */
  showTitle?: boolean;
  /** The reading's measurements, shown under the beat they were taken from; pointing at one lights its bracket. */
  measures?: React.ReactNode;
}) {
  const t = useT();
  const lens = useLens();
  const plain = lens === "me";
  const reduced = useReducedMotion();
  const data = useMemo(() => buildSee(analysis), [analysis]);
  const H = headingLevel === 2 ? "h2" : "h3";

  const lensText = (base: string, slots?: Record<string, string | number>) =>
    t(`${base}.${lens}` as Key, slots);

  if (!data.ok) {
    return (
      <section className="see" aria-labelledby="see-title">
        <H id="see-title" className={showTitle ? "display-l" : "sr-only"}>{t("see.section.title")}</H>
        <p className="lede">{t(`see.problem.${data.problem}` as Key)}</p>
        {measures}
        {data.rhythm && data.rhythm.beats.length > 0 && (
          <Card title={t("see.hear.title")} id="see-hear">
            <HearIt rhythm={data.rhythm} intro={lensText("see.hear")} clinician={lens === "clinician"} reducedMotion={reduced} />
          </Card>
        )}
      </section>
    );
  }
  return <SeeTools data={data} H={H} lensText={lensText} plain={plain} reduced={reduced} showTitle={showTitle} measures={measures} />;
}

type Ok = Extract<ReturnType<typeof buildSee>, { ok: true }>;

function SeeTools({ data, H, lensText, plain, reduced, showTitle, measures }: {
  data: Ok; H: "h2" | "h3"; lensText: (base: string, slots?: Record<string, string | number>) => string; plain: boolean; reduced: boolean;
  showTitle: boolean; measures?: React.ReactNode;
}) {
  const t = useT();
  const lens = useLens();
  const { mb, timings: tm, rhythm, vcg, loop, plan: usualPlan, variants, stripLead } = data;
  const clock = useMemo<BeatClock>(() => createBeatClock(-mb.preMs, mb.postMs, tm.pOn ?? tm.qrsOn - 80), [mb, tm]);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<BeatSpeed>("0.25");
  const [scene, setScene] = useState<Scene>("usual");
  const [hot, setHot] = useState<BeatPart | null>(null);
  const visible = useRef(true);
  const root = useRef<HTMLElement | null>(null);
  const autoplayed = useRef(false);
  const plan: HeartPlan = useMemo(
    () => (scene === "usual" ? usualPlan : heartPlan(tm, variants, { start: clock.start, end: clock.end }, scene)),
    [scene, tm, variants, clock, usualPlan],
  );
  const other: Scene | null = variants.includes("avb2") ? (tm.pOn === null ? null : "stopped") : variants.includes("pvc") || (rhythm.earlyCount > 0 && rhythm.differentCount > 0) ? "early" : null;

  // motion explains: the beat plays by itself (slowed) while on screen, unless the device asks for less motion
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => {
      visible.current = e.isIntersecting;
      if (e.isIntersecting && !autoplayed.current && !reduced) { autoplayed.current = true; setPlaying(true); }
    }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, [reduced]);
  useEffect(() => { if (reduced) setPlaying(false); }, [reduced]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let id = requestAnimationFrame(function step(now) {
      const dt = Math.min(100, now - last);
      last = now;
      if (visible.current) clock.set(advance(clock.get(), dt, Number(speed), clock.start, clock.end));
      id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [playing, speed, clock]);

  const phaseKey = (p: Phase): string => {
    const quiver = plan.atria !== "sinus" && (p === "rest" || p === "pause" || p === "atria");
    const set = plain ? "me" : "learner";
    return t(`see.phase.${set}.${quiver ? "quiver" : p}` as Key);
  };
  const phaseText = useCallback((ms: number) => {
    const p = phaseAt(tm, ms, plan.atria);
    if (scene === "stopped" && ms >= tm.qrsOn) return ms < tm.tOff ? t(`see.heart.stoppedPhase.${plain ? "me" : "learner"}` as Key) : phaseKey("rest");
    // the early beat has no atrial part: before its QRS the heart is at rest
    return phaseKey(scene === "early" && (p === "atria" || p === "pause") ? "rest" : p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tm, plan, plain, t, scene]);
  const frames = useMemo(
    () => scene === "stopped" ? stoppedFrames(tm) : (scene === "early" ? earlyFrames(plan) : stillFrames(tm, plan.atria)).map((f) => f.ms),
    [scene, plan, tm],
  );

  const timing = (v: number, src: string) => (src === "measured" ? t("see.section.measured", { ms: Math.round(v) }) : t("see.section.estimated", { ms: Math.round(v) }));
  const intro = lens === "clinician"
    ? t("see.section.clinician", {
      n: mb.nBeats,
      pr: tm.prMs !== null ? timing(tm.prMs, tm.source.pr) : t("see.section.notMeasured"),
      qrs: timing(tm.qrsMs, tm.source.qrs),
      qt: timing(tm.qtMs, tm.source.qt),
    })
    : lensText("see.section");

  const axis = loop?.limbAxisDeg ?? null;
  const loopDesc = !loop ? "" : lens === "me"
    ? t("see.loop.descMe", { dir: t(`see.loop.dir.${axisBand(axis ?? loop.qrsAxisDeg)}` as Key) })
    : lens === "learner"
      ? t("see.loop.descLearner", { deg: Math.round(axis ?? loop.qrsAxisDeg), band: t(`see.loop.band.${axisBand(axis ?? loop.qrsAxisDeg)}` as Key) })
      : t("see.loop.descClinician", {
        deg: axis === null ? "-" : Math.round(axis),
        api: data.apiAxisDeg === null ? t("see.loop.apiNone") : Math.round(data.apiAxisDeg),
        kors: Math.round(loop.qrsAxisDeg),
        qrst: loop.qrsTAngleDeg === null ? "-" : Math.round(loop.qrsTAngleDeg),
        peak: loop.qrsPeakMv.toFixed(2),
      });

  const nameOf = (v: Variant) => {
    const code = data.variantCodes.find((c) => VARIANT_OF[c] === v);
    return (code && data.variantNames[code]) || code || v;
  };

  return (
    <section ref={root} className="see" aria-labelledby="see-title" data-testid="see-your-heart">
      <div className="see-head">
        <H id="see-title" className={showTitle ? "display-l" : "sr-only"}>{t("see.section.title")}</H>
        <p className="lede">{intro}</p>
      </div>

      <section className="see-beat" aria-labelledby="see-beat">
        <h3 id="see-beat" className="sr-only">{t("see.beat.title")}</h3>
        <p className="see-made">
          {lensText("see.beat", { n: mb.nBeats, lead: stripLead, from: -mb.preMs, to: mb.postMs })}
        </p>
        <BeatStrip
          mb={mb}
          timings={tm}
          lead={stripLead}
          clock={clock}
          phaseText={phaseText}
          playing={playing}
          onPlay={setPlaying}
          speed={speed}
          onSpeed={setSpeed}
          caption={`${t("see.beat.title")}, ${stripLead}`}
          hot={hot}
          onHot={setHot}
        />
        {measures && (
          <div className="see-measures" data-hot={hot ?? undefined}
            onPointerOver={(e) => {
              const k = (e.target as HTMLElement).closest<HTMLElement>("[data-k]")?.dataset.k;
              setHot(k === "pr" || k === "qrs" ? k : k?.startsWith("qt") ? "qt" : null);
            }}
            onPointerLeave={() => setHot(null)}>
            {measures}
          </div>
        )}
      </section>

      <div className="see-two">
        <Card title={t("see.heart.title")} id="see-heart">
          <p className="see-note">{t("see.heart.label")}</p>
          {reduced ? (
            <StillFrames plan={plan} frames={frames} plain={plain} phaseText={phaseText} />
          ) : (
            <div className="mx-auto max-w-[380px]">
              <LiveHeart plan={plan} clock={clock} plain={plain} phaseText={phaseText} />
            </div>
          )}
          {other && (
            <button type="button" className="btn-secondary mt-3" aria-pressed={scene === other}
              onClick={() => setScene((s) => (s === other ? "usual" : other))}>
              {scene === other ? t("see.heart.showUsual") : t(other === "early" ? "see.heart.showEarly" : "see.heart.showStopped")}
            </button>
          )}
          <ul className="mt-3 space-y-1.5 text-sm text-ink-2">
            {scene === "early" && <li>{t(plain ? "see.heart.early.me" : "see.heart.early.learner")}</li>}
            {scene === "stopped" && <li>{t(plain ? "see.heart.stopped.me" : "see.heart.stopped.learner")}</li>}
            {variants.map((v) => (
              <li key={v}>{t(`see.heart.variant.${plain ? "me" : "learner"}.${v}` as Key, { name: nameOf(v) })}</li>
            ))}
            {tm.pOn === null && plan.atria === "sinus" && scene === "usual" && <li>{t("see.heart.untimedP")}</li>}
          </ul>
        </Card>

        <Card title={t("see.loop.title")} id="see-loop">
          <p className="see-note">{lensText("see.loop")}</p>
          {vcg && loop ? (
            <>
              {vcg.mode === "frontal" && <p className="mb-3 text-sm text-ink-3">{t("see.loop.frontalOnly")}</p>}
              <VectorLoop vcg={vcg} mb={mb} timings={tm} loop={loop} clock={clock} axisDeg={axis}
                showAxisLabel={lens !== "me"} desc={loopDesc} />
              <p className="mt-3 text-sm text-ink">{loopDesc}</p>
              {lens === "clinician" && <p className="mt-2 text-xs text-ink-3">{t("see.loop.kors")}</p>}
            </>
          ) : (
            <p className="text-sm text-ink-3">{t("see.loop.none")}</p>
          )}
        </Card>
      </div>

      {data.atria && <Card title="Every signal, one by one" id="see-ladder"><LadderStrip see={data} atria={data.atria} /></Card>}

      <Card title={t("see.hear.title")} id="see-hear">
        <HearIt rhythm={rhythm} intro={lensText("see.hear")} clinician={lens === "clinician"} reducedMotion={reduced} />
      </Card>
    </section>
  );
}

function LiveHeart({ plan, clock, plain, phaseText }: { plan: HeartPlan; clock: BeatClock; plain: boolean; phaseText: (ms: number) => string }) {
  const t = useT();
  const ms = useClockTime(clock);
  const phase = phaseText(ms);
  return (
    <>
      <HeartFigure plan={plan} ms={ms} plain={plain} label={t("see.heart.figure", { phase })} />
      <p className="mt-2 min-h-[2.5rem] text-center text-sm text-ink" aria-hidden>{phase}</p>
    </>
  );
}

function StillFrames({ plan, frames, plain, phaseText }: { plan: HeartPlan; frames: number[]; plain: boolean; phaseText: (ms: number) => string }) {
  const t = useT();
  return (
    <figure data-testid="still-frames">
      <figcaption className="mb-2 text-xs text-ink-3">{t("see.heart.framesTitle")}</figcaption>
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {frames.map((ms, i) => (
          <li key={i} className="rounded-sm border border-line p-2">
            <HeartFigure plan={plan} ms={ms} plain={plain} small label={t("see.heart.figure", { phase: phaseText(ms) })} />
            <p className="mt-1 text-xs text-ink-2">
              <span className="mr-1 font-mono text-ink-3">{i + 1} · {t("see.heart.frameAt", { ms: Math.round(ms) })}</span>
              {phaseText(ms)}
            </p>
          </li>
        ))}
      </ol>
    </figure>
  );
}

/** Still frames for a beat that never came: the upper chambers, the wait at the gate, and the moment the beat was due. */
const stoppedFrames = (t: BeatTimings) => [(t.pOn! + t.pOff!) / 2, (t.pOff! + t.qrsOn) / 2, t.qrsOn + 40];

/** Still frames for the early beat: it has no atrial part, so its frames are ventricular only. */
function earlyFrames(plan: HeartPlan): { ms: number }[] {
  const s = plan.spans;
  if (!s.lv || !s.rv) return [];
  const a = Math.min(s.lv.on, s.rv.on);
  const b = Math.max(s.lv.full, s.rv.full);
  return [a + 0.15 * (b - a), a + 0.5 * (b - a), b, (s.lv.rec + s.lv.recEnd) / 2].map((ms) => ({ ms }));
}

