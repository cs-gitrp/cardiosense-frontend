"use client";
import { useEffect, useState } from "react";
import { ExternalLink, RotateCw } from "lucide-react";
import {
  KIND_EVIDENCE, accuracyTable, errorRatio, knownKind, leadLevels, snrBand, uprightTurn,
  type ImageKind, type LeadLevel, type PhotoAnalysis, type Turn,
} from "@/lib/cardiosense/photo";
import { Segmented } from "@/components/ui/Segmented";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";
import { PhotoOverlay } from "./PhotoOverlay";

const LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];
const DOT: Record<LeadLevel, string> = {
  full: "bg-ok", partial: "bg-unsure-mark", little: "bg-unsure-mark", not_found: "bg-line-strong", unknown: "bg-line-strong",
};

/** The photo half of a photo reading: picture with traced lines (or the signal), how much of each lead was traced,
 * and how well this kind of picture reads, measured, in place of a per-lead confidence. */
export function PhotoPanel({ a, src, signal }: { a: PhotoAnalysis; src: string | null; signal: React.ReactNode }) {
  const t = useT();
  const lens = useLens();
  const im = a.image;
  const [view, setView] = useState<"photo" | "signal">("photo");
  const [traces, setTraces] = useState(true);
  const [turn, setTurn] = useState<Turn>(() => uprightTurn(im.leads) ?? 0);
  useEffect(() => { setTurn(uprightTurn(im.leads) ?? 0); }, [im]);
  const picked = im.layout_detail?.picked_by_person;
  const levels = leadLevels(im, LEADS);

  return (
    <section className="panel space-y-5 p-5" aria-labelledby="photo-h" data-guide-panel="trace">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-2xl">
          <h2 id="photo-h" className="font-display text-lg font-semibold text-ink">{t("photo.panel.title")}</h2>
          <p className="mt-1 text-sm text-ink-2">{t("photo.panel.intro")}</p>
        </div>
        <Segmented<"photo" | "signal"> label={t("photo.panel.view")} value={view} onChange={setView} size="sm"
          options={[{ value: "photo", label: t("photo.panel.viewPhoto") }, { value: "signal", label: t("photo.panel.viewSignal") }]} />
      </div>

      {view === "photo" ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <label className="inline-flex cursor-pointer items-center gap-2 text-ink-2">
              <input type="checkbox" className="h-4 w-4 accent-[color:var(--heart)]" checked={traces} onChange={(e) => setTraces(e.target.checked)} />
              {t("photo.panel.showTraces")}
            </label>
            <button type="button" className="btn-ghost inline-flex items-center gap-1.5" aria-label={t("photo.panel.turnLabel")}
              onClick={() => setTurn((x) => (((x + 90) % 360) as Turn))}>
              <RotateCw size={14} aria-hidden /> {t("photo.panel.turn")}
            </button>
            {im.layout && im.layout !== "unknown" && (
              <span className="chip">{picked ? t("photo.panel.layoutPicked", { layout: im.layout }) : t("photo.panel.layout", { layout: im.layout })}</span>
            )}
          </div>
          <PhotoOverlay image={im} src={src} turn={turn} showTraces={traces} leads={LEADS} />
        </div>
      ) : (
        <div>{signal}</div>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <h3 className="font-display text-[15px] font-semibold text-ink">{t("photo.panel.traced")}</h3>
          <p className="mt-1 text-xs text-ink-3">{t("photo.panel.tracedHint")}</p>
          <ul className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-4" aria-label={t("photo.panel.traced")}>
            {levels.map(({ lead, q }) => (
              <li key={lead} className="rounded-[8px] border border-line bg-surface-2 px-2 py-1.5"
                title={t(`photo.panel.levelLong.${q.level}` as Key)}>
                <span className="flex items-center gap-1.5">
                  <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", DOT[q.level] ?? DOT.unknown)} />
                  <span className="font-mono text-xs font-semibold text-ink">{lead}</span>
                </span>
                <span className="block text-xs text-ink-2">
                  {lens === "me" ? t(`photo.panel.levels.${q.level}` as Key)
                    : q.recovered != null ? t("photo.panel.recovered", { pct: Math.round(q.recovered * 100) }) : t(`photo.panel.levels.${q.level}` as Key)}
                </span>
                {lens === "clinician" && q.confidence != null && (
                  <span className="block font-mono text-[11px] text-ink-3">{t("photo.panel.confidence", { c: q.confidence.toFixed(2) })}</span>
                )}
              </li>
            ))}
          </ul>
          {lens === "clinician" && (
            <p className="mt-2 text-xs text-ink-3">
              {t("photo.panel.confidenceCaveat", { leads: KIND_EVIDENCE.leads, pages: KIND_EVIDENCE.pages, rho: KIND_EVIDENCE.confidenceSpearman.toFixed(2) })}
            </p>
          )}
        </div>
        <Accuracy a={a} />
      </div>

      {lens === "clinician" && <TechDetails a={a} />}
    </section>
  );
}

/** Measured accuracy by kind of picture: the honest replacement for a confidence number. */
export function Accuracy({ a }: { a: PhotoAnalysis }) {
  const t = useT();
  const lens = useLens();
  const rows = accuracyTable(a.image);
  const known = knownKind(a.image);
  const [mine, setMine] = useState<string | null>(known);
  const n = a.image.quality?.accuracy_by_image_kind?.n_records_per_kind ?? KIND_EVIDENCE.perKind;
  const max = Math.max(20, ...rows.map((r) => r.snr));
  const kindLabel = (k: string) => {
    const key = `photo.acc.kinds.${k}` as Key;
    const s = t(key);
    return s === key ? k : s;
  };
  return (
    <div>
      <h3 className="font-display text-[15px] font-semibold text-ink">{t("photo.acc.title")}</h3>
      <p className="mt-1 text-xs text-ink-3">{t("photo.acc.intro")}</p>
      <p className="mt-2 text-xs font-medium text-ink-2">{known ? t("photo.acc.pdfKnown") : t("photo.acc.which")}</p>
      <ul className="mt-2 space-y-1">
        {rows.map((r) => {
          const on = mine === r.kind;
          const band = snrBand(r.snr);
          return (
            <li key={r.kind}>
              <button type="button" aria-pressed={on} disabled={!!known}
                onClick={() => setMine(on ? null : r.kind)}
                className={cn("w-full rounded-[8px] border px-2.5 py-1.5 text-left transition-colors",
                  on ? "border-ink bg-surface-2" : "border-transparent hover:border-line", known && !on && "opacity-70")}>
                <span className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate text-ink">{kindLabel(r.kind as ImageKind)}{on && <span className="chip ml-2 align-[1px]">{t("photo.acc.yours")}</span>}</span>
                  <span className="shrink-0 font-mono text-xs text-ink-2">{t("photo.acc.snr", { db: r.snr.toFixed(1) })}</span>
                </span>
                <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-surface-3">
                  <span className={cn("block h-full rounded-full", band === "close" ? "bg-ok" : band === "rough" ? "bg-unsure-mark" : "bg-line-strong")}
                    style={{ width: `${Math.max(2, (r.snr / max) * 100)}%` }} />
                </span>
                <span className="mt-0.5 block text-xs text-ink-3">
                  {t(`photo.acc.band.${band}` as Key)}
                  {lens !== "me" && ` · ${t("photo.acc.errorRatio", { pct: Math.round(errorRatio(r.snr) * 100) })}`}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-xs text-ink-3">{t("photo.acc.method", { n })}</p>
      <a href={KIND_EVIDENCE.url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-heart hover:underline">
        {t("photo.acc.evidence")} <ExternalLink size={12} aria-hidden />
      </a>
    </div>
  );
}

function TechDetails({ a }: { a: PhotoAnalysis }) {
  const t = useT();
  const im = a.image;
  const d = im.digitiser ?? {};
  const s = im.scale ?? {};
  const r = im.rotation ?? {};
  const yn = (b?: boolean) => t(b ? "photo.tech.yes" : "photo.tech.no");
  const p = a.printout;
  const rows: [string, string][] = [
    [t("photo.tech.source"), t("photo.tech.sourceValue", { kind: im.kind, w: im.width, h: im.height })],
    [t("photo.tech.digitiser"), `${d.tool ?? "?"}${d.commit ? `, ${t("photo.tech.commit", { commit: d.commit.slice(0, 7) })}` : ""}${d.device ? `, ${d.device}` : ""}`],
    [t("photo.tech.licence"), `${d.licence ?? "?"} (Stenhede et al., Akershus University Hospital; github.com/Ahus-AIM/Open-ECG-Digitizer, run unchanged)`],
    [t("photo.tech.scale"), t("photo.tech.scaleValue", { ppm: s.px_per_mm != null ? s.px_per_mm.toFixed(2) : "?", mms: s.mm_per_s ?? "?", mmmv: s.mm_per_mV ?? "?" })],
    [t("photo.tech.seconds"), t("photo.tech.secondsValue", { s: s.measured_seconds != null ? s.measured_seconds.toFixed(2) : "?", page: s.seconds ?? "?" })],
    [t("photo.tech.layout"), `${im.layout}, ` + t("photo.tech.layoutCost", {
      cost: im.layout_detail?.matching_cost != null ? im.layout_detail.matching_cost.toFixed(3) : "?",
      labels: im.layout_detail?.lead_labels_found ?? "?",
    }) + (im.layout_detail?.tool_layout ? ` (${im.layout_detail.tool_layout})` : "")],
    [t("photo.tech.rotation"), t("photo.tech.rotationValue", { turned: yn(r.turned_90), upside: yn(r.upside_down), persp: yn(r.perspective_corrected) })],
  ];
  if (p?.available && p.engine) rows.push([t("photo.tech.text"), t("photo.tech.textValue", { engine: p.engine, lines: p.lines_read ?? "?" })]);
  if (a.timings) {
    rows.push([t("photo.tech.timings"), t("photo.tech.timingsValue", {
      dig: a.timings.digitiser_s.toFixed(1), text: a.timings.text_s.toFixed(1), read: a.timings.reading_s.toFixed(1), total: a.timings.total_s.toFixed(1),
    })]);
  }
  return (
    <div className="border-t border-line pt-4">
      <h3 className="font-display text-[15px] font-semibold text-ink">{t("photo.tech.title")}</h3>
      <dl className="mt-2 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[max-content_minmax(0,1fr)]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-ink-3">{k}</dt>
            <dd className="break-words font-mono text-xs leading-5 text-ink-2">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
