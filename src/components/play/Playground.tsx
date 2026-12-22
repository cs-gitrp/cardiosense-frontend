"use client";
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { EcgViewer } from "@/components/ecg";
import type { EcgData } from "@/components/ecg";
import { DEFAULTS, generate, toRows, type PlayParams } from "@/lib/play/generator";
import { familiarity, RANGES, type Unfamiliar } from "@/lib/play/familiar";
import { PRESETS, type PresetId } from "@/lib/play/presets";
import type { Key } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import { useLens } from "@/lib/prefs/useLens";
import "./play.css";
import { BeatViews } from "./BeatViews";
import { Bench } from "./Bench";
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
      <p className="pg-fam" role="status">
        <span>{t("play.familiar.ok")}</span> {rule}
      </p>
    );
  }
  return (
    <div role="status" id="beyond" className="pg-strange">
      <p className="display-m">{t("play.familiar.title")}</p>
      <p>{t("play.familiar.body")}</p>
      <ul>
        {reasons.map((r) => <li key={r.key}>{fmt(r)}</li>)}
      </ul>
      <p className="pg-rule">{rule}</p>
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
    <div className="pg">
      <header className="pg-head">
        <div>
          <Link href="/learn" className="pg-back">{t("learn.index.title")}</Link>
          <h1 className="display-xl">{t("play.title")}</h1>
        </div>
        <div>
          <p className="lede">{t(`play.lead.${lens}` as Key, { name: bundle?.name ?? "ptbxl71-light", version: bundle?.version ?? "" })}</p>
          <p className="pg-teach">{t("play.teaching")}</p>
        </div>
      </header>

      <div className="pg-start">
        <Presets params={params} onPick={pick} />
      </div>
      {/* its spoken description is the one under "The 12 leads"; the sliders set the same numbers */}
      <Bench params={params} set={set} onDrag={setDragging} />
      <WatchCard code={watch} onWatch={setWatch} reading={statements} bundle={bundle} dim={dim}
        status={load.status === "loading" ? (
          <div role="status" className="pg-load">
            <p>{load.total ? t("play.model.progress", { done: MB(load.loaded), total: MB(load.total) }) : t("play.model.loading", { mb: "11.4" })} {t("play.model.firstWait")}</p>
            <div aria-hidden><i style={{ transform: `scaleX(${load.total ? load.loaded / load.total : 0.04})` }} /></div>
          </div>
        ) : load.status === "error" ? <p role="alert" className="pg-load">{t("play.model.error", { message: load.message })}</p>
          : !statements ? <p role="status" className="pg-load">{t("play.model.reading")}</p> : null} />
      <FamiliarityNote reasons={fam.reasons} />

      <Controls params={params} set={set} onDrag={setDragging} />

      <section className="pg-model" aria-labelledby="play-model" aria-busy={load.status === "loading" || busy}>
        <div>
          <h2 id="play-model" className="display-l">{t("play.model.title")}</h2>
          <p className="lede">{t(`play.model.${lens}` as Key, { alpha: bundle?.conformal.alpha ?? "" })}</p>
          {bundle && <p className="pg-teach">{t("play.model.ready", { name: bundle.name, version: bundle.version })}</p>}
          <p className="pg-teach" aria-hidden>{busy && load.status === "ready" ? t("play.model.stale") : reading ? t("play.model.took", { ms: Math.round(reading.ms) }) : ""}</p>
        </div>
        {statements && <TopFindings statements={statements} watch={watch} onWatch={setWatch} dim={dim} />}
      </section>

      <section className="pg-leads" aria-labelledby="play-trace">
        <div className="pg-leads-head">
          <h2 id="play-trace" className="display-l">{t("play.trace.title")}</h2>
          <p>{t("play.trace.note")}</p>
        </div>
        <p className="sr-only">{desc}</p>
        {mounted ? <EcgViewer data={ecg} theme={theme} title={t("play.title")} defaultLayout="3x4" maxHeight={620} />
          : <div className="paper-bg h-[420px]" aria-hidden />}
      </section>

      <BeatViews params={shown} paused={dragging} />

      <section className="pg-not" aria-labelledby="play-limits">
        <h2 id="play-limits" className="display-m">{t("play.limits.title")}</h2>
        <ul>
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
