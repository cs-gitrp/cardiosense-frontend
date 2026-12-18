"use client";
/** "Where your ECG lands": the reading's compact view of the model's map, when the API placed the ECG (`map` in
 * readings of full 12-lead ECGs since 17 Dec 2026). Renders nothing for readings without it. */
import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight } from "lucide-react";
import type { Analysis } from "@/lib/cardiosense/types";
import { indexOfEcg, type MapPlacement } from "@/lib/cardiosense/hood/map";
import { int } from "@/lib/cardiosense/hood/format";
import { useReducedMotion } from "@/components/see/hooks";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import dynamic from "next/dynamic";
import { Familiarity, NeighbourList, useMapData, useTheme } from "./MapParts";

// three.js only loads when a reading has a map (keeps it out of the reading page bundle)
const MapCanvas = dynamic(() => import("./MapCanvas").then((m) => m.MapCanvas), { ssr: false });

export const LAST_PLACEMENT_KEY = "cs-map-last";

export function placementOf(a: Analysis): MapPlacement | null {
  const m = (a as Analysis & { map?: MapPlacement | null }).map;
  return m && Array.isArray(m.position) && Array.isArray(m.neighbours) && m.neighbours.length ? m : null;
}

export function rememberPlacement(p: MapPlacement, title: string) {
  try {
    sessionStorage.setItem(LAST_PLACEMENT_KEY, JSON.stringify({ placement: p, title }));
  } catch { /* private mode: the full map then offers the demos only */ }
}

export function WhereYouLand({ analysis, title }: { analysis: Analysis; title: string }) {
  const placement = placementOf(analysis);
  if (!placement) return null;
  return <Section placement={placement} title={title} />;
}

function Section({ placement, title }: { placement: MapPlacement; title: string }) {
  const t = useT();
  const lens = useLens();
  const theme = useTheme();
  const reduced = useReducedMotion();
  const { state, retry } = useMapData();
  const map = state.k === "ready" ? state.map : null;
  const glow = useMemo(
    () => (map ? placement.neighbours.slice(0, placement.glow).map((n) => indexOfEcg(map, n.ecg_id)).filter((i) => i >= 0) : []),
    [map, placement],
  );
  return (
    <section aria-labelledby="land-h" className="panel space-y-4 p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl space-y-1">
          <h2 id="land-h" className="font-display text-lg font-semibold text-ink">{t("hood.where.title")}</h2>
          <p className="text-sm text-ink-2">{t(`hood.where.lead.${lens}`, { n: int(map?.meta.n ?? 21799), k: placement.k })}</p>
        </div>
        <Link href="/see/map?from=reading" onClick={() => rememberPlacement(placement, title)} className="btn-secondary">
          {t("hood.where.open")} <ArrowRight size={15} aria-hidden />
        </Link>
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div>
          {state.k === "ready" ? (
            <MapCanvas
              map={state.map}
              theme={theme}
              reduced={reduced}
              you={placement.position}
              glow={glow}
              label={`${t("hood.map.canvas", { n: int(state.map.n) })} ${t("hood.map.canvasYou", { k: placement.glow })}`}
              keysHint={t("hood.map.keys")}
              className="relative h-[300px] w-full overflow-hidden rounded-[14px] border border-line bg-surface-2 outline-none focus-visible:ring-2 focus-visible:ring-heart"
            />
          ) : state.k === "error" ? (
            <div role="alert" className="rounded-[14px] border border-line bg-surface-2 px-5 py-4 text-sm text-ink-2">
              <p>{t("hood.map.failed")}</p>
              <button type="button" className="btn-secondary mt-3" onClick={retry}>{t("hood.common.retry")}</button>
            </div>
          ) : (
            <div role="status" className="flex h-[300px] items-center justify-center rounded-[14px] border border-line bg-surface-2 text-sm text-ink-3">
              {t("hood.map.loadingPlain")}
            </div>
          )}
        </div>
        <div className="space-y-5">
          <NeighbourList placement={placement} count={placement.glow} theme={theme} />
          {map && <Familiarity placement={placement} meta={map.meta} />}
        </div>
      </div>
    </section>
  );
}
