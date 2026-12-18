"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { MapCanvas } from "@/components/hood/MapCanvas";
import { FamiliarityLimits, Familiarity, Legend, NeighbourList, coreMb, useMapData, useTheme } from "@/components/hood/MapParts";
import { LAST_PLACEMENT_KEY } from "@/components/hood/WhereYouLand";
import { useReducedMotion } from "@/components/see/hooks";
import { indexOfEcg, loadEmbeddings, placeRecord, type MapData, type MapPlacement } from "@/lib/cardiosense/hood/map";
import { f3, int, pc } from "@/lib/cardiosense/hood/format";
import { nameFor } from "@/lib/cardiosense/findings/atlas";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";

type Sample = { name: string; label: string };
type Choice = { id: string; label: string; ecgId?: number };

function readLast(): { placement: MapPlacement; title: string } | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(LAST_PLACEMENT_KEY) ?? "null");
    return v?.placement?.position ? v : null;
  } catch {
    return null;
  }
}

/** /see/map: the whole map, with your last reading or a demo ECG placed on it. */
export default function MapRoom() {
  const t = useT();
  const lens = useLens();
  const theme = useTheme();
  const reduced = useReducedMotion();
  const params = useSearchParams();
  const { state, retry } = useMapData();
  const [samples, setSamples] = useState<Sample[]>([]);
  const [last, setLast] = useState<{ placement: MapPlacement; title: string } | null>(null);
  const [choice, setChoice] = useState<string>("none");
  const [placed, setPlaced] = useState<{ id: string; p: MapPlacement } | null>(null);
  const [working, setWorking] = useState(false);
  const [shown, setShown] = useState<string | null>(null);
  const [fps, setFps] = useState<{ fps: number; low: boolean } | null>(null);
  const full = useRef<MapData | null>(null);

  const from = params.get("from");
  useEffect(() => {
    const l = readLast();
    setLast(l);
    if (l && from === "reading") setChoice("yours");
    fetch("/examples/samples.json").then((r) => (r.ok ? r.json() : [])).then(setSamples).catch(() => setSamples([]));
  }, [from]);

  const map = state.k === "ready" ? state.map : null;
  const choices: Choice[] = useMemo(() => [
    { id: "none", label: t("hood.map.pickNone") },
    ...(last ? [{ id: "yours", label: t("hood.map.pickYours") }] : []),
    ...samples.map((s) => ({ id: s.name, label: nameFor(s.label), ecgId: Number(s.name.slice(5, 10)) })),
  ], [last, samples, t]);

  // place a demo ECG in the browser (same rules as the server; it is a fold-10 record, already on the map)
  const demoId = samples.find((x) => x.name === choice) ? Number(choice.slice(5, 10)) : null;
  useEffect(() => {
    if (!map || demoId == null) return;
    let live = true;
    setWorking(true);
    (full.current ? Promise.resolve(full.current) : loadEmbeddings(map))
      .then((m) => {
        if (!live) return;
        full.current = m;
        const i = indexOfEcg(m, demoId);
        if (i >= 0) setPlaced({ id: choice, p: placeRecord(m, i) });
      })
      .catch(() => live && setPlaced(null))
      .finally(() => live && setWorking(false));
    return () => { live = false; };
  }, [map, demoId, choice]);

  const placement = choice === "yours" ? last?.placement ?? null : placed?.id === choice ? placed.p : null;
  const glow = useMemo(
    () => (map && placement ? placement.neighbours.slice(0, placement.glow).map((n) => indexOfEcg(map, n.ecg_id)).filter((i) => i >= 0) : []),
    [map, placement],
  );
  const shownSet = useMemo(() => (shown ? new Set([shown]) : null), [shown]);
  const meta = map?.meta;
  const agree = meta?.agreement_fold10;
  const label = map ? `${t("hood.map.canvas", { n: int(map.n) })}${placement ? ` ${t("hood.map.canvasYou", { k: placement.glow })}` : ""}` : "";

  return (
    <div className="space-y-8">
      <header className="space-y-3">
        <p className="label-mono"><Link href="/see" className="hover:text-heart">{t("hood.map.eyebrow")}</Link></p>
        <h1 className="display-l text-ink">{t("hood.map.title")}</h1>
        <p className="max-w-3xl text-ink-2">
          {t(`hood.map.lead.${lens}`, meta ? { n: int(meta.n), dims: meta.dims, var: pc(meta.embedding.pca_explained_variance, 0), k: meta.k, raw: int(meta.embedding.dims_raw) } : {})}
        </p>
      </header>

      {state.k === "error" ? (
        <div role="alert" className="panel px-5 py-4 text-sm text-ink-2">
          <p>{t("hood.map.failed")}</p>
          <button type="button" className="btn-secondary mt-3" onClick={retry}>{t("hood.common.retry")}</button>
        </div>
      ) : !map || !meta ? (
        <div role="status" className="panel flex h-[420px] items-center justify-center text-sm text-ink-3">{t("hood.map.loadingPlain")}</div>
      ) : (
        <>
          <div className="space-y-2">
            <p className="label-mono" id="pick-h">{t("hood.map.pick")}</p>
            <div role="group" aria-labelledby="pick-h" className="flex flex-wrap gap-2">
              {choices.map((c) => (
                <button key={c.id} type="button" aria-pressed={choice === c.id} onClick={() => setChoice(c.id)}
                  className={cn("chip", choice === c.id ? "border-heart bg-heart-soft text-ink" : "hover:text-ink")}>
                  {c.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-ink-3">{t("hood.map.pickHint")}</p>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <div className="space-y-3">
              <MapCanvas
                map={map} theme={theme} reduced={reduced} you={placement?.position ?? null} glow={glow} shown={shownSet}
                label={label} keysHint={t("hood.map.keys")} onFps={(f, low) => setFps({ fps: f, low })}
                className="relative h-[360px] w-full overflow-hidden rounded-[14px] border border-line bg-surface-2 outline-none focus-visible:ring-2 focus-visible:ring-heart sm:h-[520px]"
              />
              <p className="text-xs text-ink-3">
                {t("hood.map.keys")} {reduced && t("hood.map.still")}{" "}
                {fps && lens === "clinician" && <span data-testid="fps">{t(fps.low ? "hood.map.fpsLow" : "hood.map.fps", { fps: Math.round(fps.fps) })}</span>}
              </p>
              <Legend map={map} theme={theme} shown={shown} onShown={setShown} />
            </div>
            <aside className="space-y-5" aria-live="polite">
              {working && <p role="status" className="text-sm text-ink-3">{t("hood.map.placing")}</p>}
              {placement ? (
                <>
                  <NeighbourList placement={placement} count={placement.glow} theme={theme} level={2} />
                  <Familiarity placement={placement} meta={meta} details={false} level={2} />
                </>
              ) : (
                <p className="text-sm text-ink-2">{t("hood.map.pickPrompt")}</p>
              )}
              <p className="text-xs text-ink-3">{t("hood.common.notYours")}</p>
            </aside>
          </div>

          <section aria-labelledby="fam-h" className="space-y-3">
            <h2 id="fam-h" className="display-m text-ink">{t("hood.fam.can.title")}</h2>
            <FamiliarityLimits meta={meta} table={lens !== "me"} titled={false} />
          </section>

          <section aria-labelledby="how-h" className="grid gap-5 md:grid-cols-2">
            <div className="panel space-y-2 p-5">
              <h2 id="how-h" className="font-display text-lg font-semibold text-ink">{t("hood.map.how.title")}</h2>
              <p className="text-sm text-ink-2">{t(`hood.map.how.${lens}`, howSlots(map))}</p>
            </div>
            {agree && (
              <div className="panel space-y-2 p-5">
                <h2 className="font-display text-lg font-semibold text-ink">{t("hood.map.agree.title")}</h2>
                <p className="text-sm text-ink-2">
                  {t(`hood.map.agree.${lens}`, {
                    pct: pc(agree.superclass_top1.agreement), base: pc(agree.superclass_top1.majority_class_rate),
                    shuffled: pc(agree.superclass_top1.shuffled_labels), n: int(agree.superclass_top1.n), k: agree.k,
                    any5: pc(agree.dominant_in_nearest5.any_of_5), knn: f3(agree.knn_label_auc.macro_auc),
                    stmts: agree.knn_label_auc.statements,
                  })}
                </p>
              </div>
            )}
          </section>
          <p className="text-xs text-ink-3">
            <a href="https://doi.org/10.13026/kfzx-aw45" target="_blank" rel="noopener noreferrer" className="underline decoration-line-strong underline-offset-2 hover:text-heart">{t("hood.common.credit")}</a>
          </p>
        </>
      )}
    </div>
  );
}

function howSlots(map: MapData) {
  const m = map.meta;
  return {
    k: m.k, raw: int(m.embedding.dims_raw), dims: m.dims, var: pc(m.embedding.pca_explained_variance, 0),
    mb: coreMb(m, true), shift: f3(m.layout.placement_check.median_shift), gap: f3(m.layout.placement_check.median_nearest_gap),
  };
}
