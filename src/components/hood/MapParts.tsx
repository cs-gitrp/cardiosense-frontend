"use client";
/** Pieces of the model's map shared by /see/map and the reading's "Where your ECG lands": loading the map once,
 * the nearest neighbours with their cardiologist labels, the familiarity score told honestly, and the legend. */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { findingFor } from "@/lib/cardiosense/findings";
import { nameFor } from "@/lib/cardiosense/findings/atlas";
import { learnHref } from "@/lib/cardiosense/findings/slug";
import { familiarityBand, loadMap, type MapData, type MapMeta, type MapPlacement } from "@/lib/cardiosense/hood/map";
import { f3, int, pc } from "@/lib/cardiosense/hood/format";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLens } from "@/lib/prefs/useLens";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import { cn } from "@/lib/utils";
import { colourFor } from "./palette";

// one download per page view, shared by every map on the page
let pending: Promise<MapData> | null = null;
export function loadMapOnce(): Promise<MapData> {
  if (!pending) pending = loadMap().catch((e) => { pending = null; throw e; });
  return pending;
}
/** tests only */
export function resetMapCache() { pending = null; }

export type MapState = { k: "loading" } | { k: "ready"; map: MapData } | { k: "error" };
export function useMapData(): { state: MapState; retry: () => void } {
  const [state, setState] = useState<MapState>({ k: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ k: "loading" });
    loadMapOnce().then((map) => live && setState({ k: "ready", map })).catch(() => live && setState({ k: "error" }));
    return () => { live = false; };
  }, [attempt]);
  return { state, retry: useCallback(() => setAttempt((a) => a + 1), []) };
}

/** 57 -> "57th" (percentiles are written the English way in both languages) */
export function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${s}`;
}

export const coreMb = (meta: Pick<MapMeta, "files">, withEmbeddings = false) =>
  (Object.entries(meta.files).filter(([n, f]) => f.for !== "server" && (withEmbeddings || n !== "embeddings_int8.bin"))
    .reduce((a, [, f]) => a + f.bytes, 0) / 1e6).toFixed(1);

export function useTheme(): "light" | "dark" {
  return usePrefsOptional()?.resolvedTheme === "dark" ? "dark" : "light";
}

export function FindingLink({ code }: { code: string }) {
  const lens = useLens();
  const name = nameFor(code);
  return (
    <>
      {findingFor(code) ? (
        <Link href={learnHref(code)} className="text-ink underline decoration-line-strong underline-offset-2 hover:text-heart">{name}</Link>
      ) : (
        <span className="text-ink">{name}</span>
      )}
      {lens === "clinician" && <span className="font-mono text-xs text-ink-3"> ({code})</span>}
    </>
  );
}

/** The `count` nearest neighbours, each with its cardiologist labels (the main one links to its atlas page). */
export function NeighbourList({ placement, count, theme, level = 3, open, onOpen }: {
  placement: MapPlacement; count: number; theme: "light" | "dark"; level?: 2 | 3;
  /** on a reading: open a neighbour's beat beside the person's own (only those the API marked can_open) */
  open?: number | null; onOpen?: (id: number | null) => void;
}) {
  const H = level === 2 ? "h2" : "h3";
  const t = useT();
  const lens = useLens();
  const list = placement.neighbours.slice(0, count);
  return (
    <div className="near">
      <H>{t("hood.where.nearest", { n: list.length })}</H>
      <ol>
        {list.map((nb) => {
          const others = nb.labels.filter((c) => c !== nb.dominant);
          return (
            <li key={nb.ecg_id}>
              <span aria-hidden className="near-dot" style={{ background: colourFor(nb.superclass, theme) }} />
              <div>
                <p>
                  <span className="near-id">{t("hood.where.record", { id: nb.ecg_id })}</span>
                  {lens === "clinician" && <span className="near-id"> · {t("hood.where.distance", { d: nb.distance.toFixed(2) })}</span>}
                </p>
                <p className="near-name">
                  {nb.dominant ? <FindingLink code={nb.dominant} /> : <span className="text-ink-2">{t("hood.where.noLabel")}</span>}
                  {nb.superclass && lens !== "me" && <span className="text-ink-3"> · {t(`hood.super.${nb.superclass}` as Key)}</span>}
                </p>
                {lens !== "me" && others.length > 0 && (
                  <p className="near-all">
                    {t("hood.where.all")}: {others.map((c, i) => <span key={c}>{i ? ", " : ""}<FindingLink code={c} /></span>)}
                  </p>
                )}
                {onOpen && nb.can_open === true && (
                  <button type="button" className="pen-link near-open" aria-expanded={open === nb.ecg_id}
                    onClick={() => onOpen(open === nb.ecg_id ? null : nb.ecg_id)}>
                    {open === nb.ecg_id ? "Close" : "Beside yours"}<span className="sr-only">: ECG {nb.ecg_id}</span>
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <p className="near-all">{t("hood.where.notDiagnosis")}</p>
    </div>
  );
}

/** The familiarity percentile, in words that do not over-claim, and (on request) what it can and can't show. */
export function Familiarity({ placement, meta, details = true, level = 3 }: { placement: MapPlacement; meta: MapMeta; details?: boolean; level?: 2 | 3 }) {
  const H = level === 2 ? "h2" : "h3";
  const t = useT();
  const band = familiarityBand(placement.familiarity, meta);
  const p = ordinal(Math.round(placement.familiarity.percentile));
  return (
    <div className="near">
      <H>{t("hood.fam.title")}</H>
      <p className={cn(band === "unfamiliar" ? "text-ink" : "text-ink-2")} data-testid="familiarity">
        {t(`hood.fam.${band}`, { p })}
      </p>
      <p className="near-all">{t("hood.fam.scale")}</p>
      {details && <FamiliarityLimits meta={meta} />}
    </div>
  );
}

/** What familiarity can and can't show, with the measured AUCs (meta.json, written by the evidence job). */
export function FamiliarityLimits({ meta, table = false, titled = true }: { meta: MapMeta; table?: boolean; titled?: boolean }) {
  const t = useT();
  const lens = useLens();
  const pw = meta.familiarity.power;
  const ext = pw.external_all;
  const slots = {
    ext: f3(ext?.auc), extLo: f3(ext?.auc_ci95[0]), extHi: f3(ext?.auc_ci95[1]),
    extFlag: pc(ext?.flagged_share.p99.probe), cleanFlag: pc(ext?.flagged_share.p99.clean),
    wander: f3(pw.damaged_wander_mV?.auc), noise: f3(pw.damaged_white_noise_mV?.auc), flat: f3(pw.damaged_leads_off?.auc),
    k: meta.k, n9: int(meta.familiarity.n_calibration), n10: int(meta.familiarity.fold10.n),
  };
  return (
    <div className="fam-can">
      {titled && <p className="fam-can-h">{t("hood.fam.can.title")}</p>}
      <p>{t(`hood.fam.can.${lens}`, slots)}</p>
      {table && <PowerTable meta={meta} />}
    </div>
  );
}

const PROBES = ["external_georgia", "external_cpsc2018", "external_shaoxing", "external_all", "damaged_white_noise_mV", "damaged_leads_off", "damaged_wander_mV"] as const;

export function PowerTable({ meta }: { meta: MapMeta }) {
  const t = useT();
  const rows = PROBES.filter((p) => meta.familiarity.power[p]);
  return (
    <div className="relative overflow-x-auto" tabIndex={0}>
      <table className="w-full min-w-[480px] text-left text-sm">
        <thead className="text-sm text-ink-3">
          <tr>
            <th scope="col" className="py-1.5 pr-3 font-medium">{t("hood.fam.cols.probe")}</th>
            <th scope="col" className="py-1.5 pr-3 font-medium">{t("hood.fam.cols.n")}</th>
            <th scope="col" className="py-1.5 pr-3 font-medium">{t("hood.fam.cols.auc")}</th>
            <th scope="col" className="py-1.5 font-medium">{t("hood.fam.cols.flagged")}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((p) => {
            const r = meta.familiarity.power[p];
            return (
              <tr key={p}>
                <th scope="row" className="py-1.5 pr-3 font-normal text-ink">{t(`hood.fam.probe.${p}`)}</th>
                <td className="py-1.5 pr-3 font-mono tabular-nums text-ink-2">{int(r.n_probe)}</td>
                <td className="py-1.5 pr-3 font-mono tabular-nums text-ink">{f3(r.auc)} <span className="text-xs text-ink-3">({f3(r.auc_ci95[0])}–{f3(r.auc_ci95[1])})</span></td>
                <td className="py-1.5 font-mono tabular-nums text-ink-2">{pc(r.flagged_share.p99.probe)} <span className="text-xs text-ink-3">/ {pc(r.flagged_share.p99.clean)}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export const GROUPS = ["NORM", "MI", "STTC", "CD", "HYP", "none"] as const;

/** Colour key that is also a filter: each group can be shown alone, so colour is never the only cue. */
export function Legend({ map, theme, shown, onShown }: { map: MapData; theme: "light" | "dark"; shown: string | null; onShown: (g: string | null) => void }) {
  const t = useT();
  const counts: Record<string, number> = {};
  for (let i = 0; i < map.n; i++) {
    const s = map.superclass[i] === 255 ? "none" : map.meta.superclasses[map.superclass[i]];
    counts[s] = (counts[s] ?? 0) + 1;
  }
  return (
    <div className="sky-legend" data-one={shown ? "" : undefined}>
      <p className="sky-h">{t("hood.map.legend")}</p>
      <ul>
        {GROUPS.map((g) => {
          const on = shown === g;
          return (
            <li key={g}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onShown(on ? null : g)}
                title={on ? t("hood.map.legendAll") : t("hood.map.legendOnly", { group: t(`hood.super.${g}`) })}
                className="sky-group"
              >
                <span aria-hidden className="near-dot" style={{ background: colourFor(g === "none" ? null : g, theme) }} />
                {t(`hood.super.${g}`)}
                <span className="near-id">{t("hood.map.legendCount", { n: int(counts[g] ?? 0) })}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
