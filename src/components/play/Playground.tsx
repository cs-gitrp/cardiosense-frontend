"use client";
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { EcgViewer } from "@/components/ecg";
import type { EcgData } from "@/components/ecg";
import { DEFAULTS, generate, toRows, type PlayParams } from "@/lib/play/generator";
import { familiarity, RANGES, type Unfamiliar } from "@/lib/play/familiar";
import { PRESETS, type PresetId } from "@/lib/play/presets";
import type { Key } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import { useLens } from "@/lib/prefs/useLens";
import { BeatViews } from "./BeatViews";
import { Controls, Presets } from "./Controls";
import { TopFindings, WatchCard } from "./Findings";
import { useModelReader, type WorkerLike } from "./useModelReader";

const DISPLAY_FS = 250;
const MB = (b: number) => (b / 1e6).toFixed(1);

function FamiliarityNote({ reasons }: { reasons: Unfamiliar[] }) {
  const t = useT();
  const fmt = (r: Unfamiliar) => {
    const n = (v: number) => (r.key === "stUp" || r.key === "stDown" ? v.toFixed(2) : String(Math.round(v)));
    return t(`play.familiar.${r.key}` as Key, { value: n(r.value), lo: n(r.lo), hi: n(r.hi) });
  };
  const rule = t("play.familiar.rule", { n: RANGES.ranges.qrs_ms.n.toLocaleString("en-US") });
  if (!reasons.length) {
    return (
      <p className="text-[12.5px] text-ink-3" role="status">
        <span className="font-medium text-ink-2">{t("play.familiar.ok")}</span> {rule}
      </p>
    );
  }
  return (
    <div role="status" className="rounded-[14px] border border-[color:var(--call-unsure-line)] bg-unsure-soft px-4 py-3">
      <p className="flex items-center gap-2 font-semibold text-unsure"><TriangleAlert size={17} aria-hidden />{t("play.familiar.title")}</p>
      <p className="mt-1 text-[13.5px] text-ink-2">{t("play.familiar.body")}</p>
      <ul className="mt-1.5 list-disc pl-5 text-[13px] text-ink-2">
        {reasons.map((r) => <li key={r.key}>{fmt(r)}</li>)}
      </ul>
      <p className="mt-1.5 text-[12px] text-ink-3">{rule}</p>
    </div>
  );
}

export function Playground({ createWorker }: { createWorker?: () => WorkerLike }) {
  const t = useT();
  const lens = useLens();
  const theme = usePrefsOptional()?.resolvedTheme ?? "light";
  const [params, setParams] = useState<PlayParams>(DEFAULTS);
  const [watch, setWatch] = useState("1AVB");
  const [dragging, setDragging] = useState(false);
  // the viewer draws in the browser's theme, which the server cannot know when it is "system"
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const set = useCallback((p: Partial<PlayParams>) => setParams((q) => ({ ...q, ...p })), []);
  const pick = useCallback((id: PresetId) => { setParams(PRESETS[id].params); setWatch(PRESETS[id].watch); }, []);

  // the trace follows the sliders as fast as the browser can draw; React may skip frames under load (deferred)
  const shown = useDeferredValue(params);
  const ecg = useMemo<EcgData>(() => {
    const g = generate(shown, { fs: DISPLAY_FS });
    return { fs: g.fs, leads: [...g.leads], signal: toRows(g) };
  }, [shown]);
  const fam = useMemo(() => familiarity(params), [params]);

  const { load, reading, busy } = useModelReader(params, createWorker);
  const bundle = load.status === "ready" ? load.bundle : null;
  const statements = reading?.statements ?? null;
  const dim = !fam.familiar;

  const desc = t("play.trace.desc", {
    rhythm: t(`play.controls.${shown.rhythm}` as Key), hr: Math.round(shown.hr),
    pr: shown.rhythm === "af" ? t("play.trace.prNone") : `${Math.round(shown.pr)} ms`, qrs: Math.round(shown.qrs),
    qt: Math.round(shown.qt), axis: Math.round(shown.axis), st: shown.st.toFixed(2),
  });

  return (
    <div className="space-y-6">
      <header className="max-w-3xl">
        <Link href="/learn" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-3 hover:text-heart">
          <ArrowLeft size={14} aria-hidden /> {t("learn.index.title")}
        </Link>
        <p className="label-mono mt-3">{t("play.eyebrow")}</p>
        <h1 className="display-l mt-1 text-ink">{t("play.title")}</h1>
        <p className="mt-3 text-ink-2">
          {t(`play.lead.${lens}` as Key, { name: bundle?.name ?? "ptbxl71-light", version: bundle?.version ?? "" })}
        </p>
        <p className="mt-2 text-[13px] text-ink-3">{t("play.teaching")}</p>
      </header>

      <Presets params={params} onPick={pick} />

      <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="order-2 min-w-0 space-y-5 lg:order-none">
          <Controls params={params} set={set} onDrag={setDragging} />
        </div>
        {/* on a phone the trace comes first, so it stays in view above the sliders */}
        <div className="order-1 min-w-0 space-y-4 lg:order-none">
          <section className="panel min-w-0 p-4 sm:p-5" aria-labelledby="play-trace">
            <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="play-trace" className="font-display text-[15px] font-semibold text-ink">{t("play.trace.title")}</h2>
              <p className="text-[12px] text-ink-3">{t("play.trace.note")}</p>
            </div>
            <p className="sr-only">{desc}</p>
            {mounted ? <EcgViewer data={ecg} theme={theme} title={t("play.title")} defaultLayout="3x4" maxHeight={520} />
              : <div className="ecg-paper h-[360px] rounded-[10px]" aria-hidden />}
          </section>
          <FamiliarityNote reasons={fam.reasons} />
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="panel min-w-0 p-5" aria-labelledby="play-model" aria-busy={load.status === "loading" || busy}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="play-model" className="font-display text-[15px] font-semibold text-ink">{t("play.model.title")}</h2>
            <span className="text-[12px] text-ink-3" aria-hidden>{busy && load.status === "ready" ? t("play.model.stale") : reading ? t("play.model.took", { ms: Math.round(reading.ms) }) : ""}</span>
          </div>
          <p className="mt-1 text-[13px] text-ink-2">{t(`play.model.${lens}` as Key, { alpha: bundle?.conformal.alpha ?? "" })}</p>
          <div className="mt-3">
            {load.status === "loading" && (
              <div role="status">
                <p className="text-[13.5px] text-ink-2">
                  {load.total ? t("play.model.progress", { done: MB(load.loaded), total: MB(load.total) }) : t("play.model.loading", { mb: "11.4" })}
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
                  <div className="h-full rounded-full bg-heart" style={{ width: `${load.total ? (100 * load.loaded) / load.total : 4}%`, transition: "width var(--t) var(--ease-out)" }} />
                </div>
                <p className="mt-2 text-[12.5px] text-ink-3">{t("play.model.firstWait")}</p>
              </div>
            )}
            {load.status === "error" && <p role="alert" className="text-[13.5px] text-ink-2">{t("play.model.error", { message: load.message })}</p>}
            {load.status === "ready" && !statements && <p role="status" className="text-[13.5px] text-ink-2">{t("play.model.reading")}</p>}
            {statements && <TopFindings statements={statements} watch={watch} onWatch={setWatch} dim={dim} />}
            {bundle && <p className="mt-3 text-[12px] text-ink-3">{t("play.model.ready", { name: bundle.name, version: bundle.version })}</p>}
          </div>
        </section>
        <WatchCard code={watch} onWatch={setWatch} reading={statements} bundle={bundle} dim={dim} />
      </div>

      <BeatViews params={shown} paused={dragging} />

      <section className="panel p-5" aria-labelledby="play-limits">
        <h2 id="play-limits" className="font-display text-[15px] font-semibold text-ink">{t("play.limits.title")}</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[13.5px] text-ink-2">
          <li>{t("play.limits.one")}</li>
          <li>{t("play.limits.two")}</li>
          <li>{t("play.limits.three")}</li>
          <li>{t("play.limits.four")}</li>
          {reading && <li>{t("play.limits.speed", { ms: Math.round(reading.ms) })}</li>}
        </ul>
      </section>
    </div>
  );
}
