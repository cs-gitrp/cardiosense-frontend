"use client";
import { ArrowDown, ArrowUp, CheckCircle2, Info, Minus } from "lucide-react";
import { formatDay } from "@/components/keep/useKeep";
import type { Analysis } from "@/lib/cardiosense/types";
import type { ReadingMeta } from "@/lib/keep/types";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { compareWithClinic, leadISeries } from "@/lib/watch/clinic";
import { stripMoment } from "@/lib/watch/strip";
import type { StripMeta, WatchStrip } from "@/lib/watch/types";
import { Trace } from "./WatchTrace";
import { stripWhen } from "./parts";

/** The watch strip beside the clinic 12-lead's lead I: traces, then rate, early beats and rhythm, each with its rule. */
export function ClinicCompareView({ meta, strip, reading, analysis }: { meta: StripMeta; strip: WatchStrip; reading: ReadingMeta; analysis: Analysis }) {
  const t = useT();
  const lens = useLens();
  const clinicAt = reading.recordedAt ? Date.parse(`${reading.recordedAt}T12:00:00`) : Date.parse(reading.savedAt);
  const stripLater = stripMoment(meta) >= clinicAt;
  const c = compareWithClinic(strip, analysis, stripLater);
  const lead = leadISeries(analysis.display);
  const call = (x: string | null) => (x === "likely" ? t("watch.rhythm.calls.likely") : x === "unlikely" ? t("watch.rhythm.calls.unlikely") : x === "can't tell" ? t("watch.rhythm.calls.cantTell") : t("watch.rhythm.calls.none"));
  const r0 = (v: number | null) => (v == null ? "–" : String(Math.round(v)));
  const tag = (later: boolean) => (later ? t("watch.compare.later") : t("watch.compare.earlier"));

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="panel p-4"><p className="label-mono">{t("watch.compare.watch")} · {tag(stripLater)}</p><p className="mt-1 font-medium text-ink">{stripWhen(meta)}</p><p className="text-sm text-ink-2">“{meta.label ?? "–"}”</p></div>
        <div className="panel p-4"><p className="label-mono">{t("watch.compare.clinic")} · {tag(!stripLater)}</p><p className="mt-1 font-medium text-ink">{formatDay(reading.recordedAt ?? reading.savedAt)}</p><p className="break-words text-sm text-ink-2">{reading.title}</p></div>
      </div>

      <p data-testid="compare-verdict" className="flex items-start gap-2 rounded-[12px] border border-line bg-surface-2 px-4 py-3 text-ink">
        {c.nothingChanged ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-ok" aria-hidden /> : <Info size={18} className="mt-0.5 shrink-0 text-ink-2" aria-hidden />}
        {c.nothingChanged ? t("watch.compare.nothing") : t("watch.compare.something")}
      </p>

      <section className="panel space-y-3 p-4 sm:p-5" aria-labelledby="wc-traces">
        <h2 id="wc-traces" className="font-display text-lg font-semibold text-ink">{t("watch.compare.traces")}</h2>
        <figure className="min-w-0 space-y-1">
          <figcaption className="text-xs text-ink-3">{t("watch.compare.watch")}</figcaption>
          <Trace values={strip.display.signal} fs={strip.display.fs} seconds={10} rows={[5, 10]} beats={strip.beats.list.filter((b) => b.t < 10)}
            label={t("watch.compare.watch")} className="overflow-hidden rounded-[8px] border border-line" />
        </figure>
        <figure className="min-w-0 space-y-1">
          <figcaption className="text-xs text-ink-3">{t("watch.compare.clinic")} · I</figcaption>
          {lead ? <Trace values={lead.values} fs={lead.fs} seconds={10} rows={[5, 10]} label={`${t("watch.compare.clinic")}, lead I`} className="overflow-hidden rounded-[8px] border border-line" />
            : <p className="text-sm text-ink-2">{t("watch.compare.noLeadI")}</p>}
        </figure>
      </section>

      <section className="panel divide-y divide-line" aria-label={t("watch.compare.title")}>
        <div className="grid gap-2 p-4 sm:grid-cols-[10rem_1fr]" data-testid="cmp-rate">
          <h3 className="font-medium text-ink">{t("watch.compare.rate")}</h3>
          <div className="space-y-1">
            <p className="font-mono text-sm tabular-nums text-ink-2">{t("watch.compare.watch")} {r0(c.rate.watch)} bpm · {t("watch.compare.clinic")} {r0(c.rate.clinic)} bpm</p>
            <p className="inline-flex items-center gap-1 font-medium text-ink">
              {c.rate.verdict === "up" ? <ArrowUp size={15} aria-hidden className="text-ink-2" /> : c.rate.verdict === "down" ? <ArrowDown size={15} aria-hidden className="text-ink-2" /> : <Minus size={15} aria-hidden className="text-ink-3" />}
              {c.rate.verdict === "up" ? t("watch.compare.rateUp", { d: Math.round(Math.abs(c.rate.diff!)) })
                : c.rate.verdict === "down" ? t("watch.compare.rateDown", { d: Math.round(Math.abs(c.rate.diff!)) })
                : c.rate.verdict === "same" ? t("watch.compare.rateSame") : t("watch.compare.rateMissing")}
            </p>
            {lens !== "me" && <p className="text-xs text-ink-3">{t("watch.compare.rateRule", { t: c.rate.threshold })}</p>}
          </div>
        </div>
        <div className="grid gap-2 p-4 sm:grid-cols-[10rem_1fr]" data-testid="cmp-early">
          <h3 className="font-medium text-ink">{t("watch.compare.early")}</h3>
          <div className="space-y-1 text-sm text-ink-2">
            <p>{t("watch.compare.watch")}: {c.early.watch.typed ? t("watch.compare.earlyWatch", { s: c.early.watch.S, v: c.early.watch.V, sec: Math.round(c.early.watch.seconds) }) : t("watch.compare.earlyWatchUntyped")}</p>
            <p>{t("watch.compare.clinic")}: {c.early.clinic.length ? c.early.clinic.map((x) => t("watch.compare.earlyClinic", { name: x.name, call: call(x.call) })).join(" · ") : t("watch.compare.earlyClinicNone")}</p>
            <p className="text-xs text-ink-3">{t("watch.compare.earlyRule", { sec: Math.round(c.early.watch.seconds) })}</p>
          </div>
        </div>
        <div className="grid gap-2 p-4 sm:grid-cols-[10rem_1fr]" data-testid="cmp-rhythm">
          <h3 className="font-medium text-ink">{t("watch.compare.rhythm")}</h3>
          <div className="space-y-1 text-sm text-ink-2">
            {!c.rhythm.comparable ? <p>{t("watch.compare.rhythmNotComparable")}</p> : c.rhythm.rows.length === 0 ? <p>{t("watch.compare.rhythmNone")}</p> : (
              <ul className="space-y-1">
                {c.rhythm.rows.map((r) => (
                  <li key={r.code} className="flex flex-wrap items-baseline gap-x-2">
                    <span className="text-ink">{r.name}</span>
                    <span>{t("watch.compare.watch")}: {call(r.watch)}{lens === "clinician" && r.pw != null ? ` (${r.pw.toFixed(2)})` : ""}</span>
                    <span>· {t("watch.compare.clinic")}: {call(r.clinic)}{lens === "clinician" && r.pc != null ? ` (${r.pc.toFixed(2)})` : ""}</span>
                    {r.differs && <span className="chip">{t("watch.compare.differs")}</span>}
                  </li>
                ))}
              </ul>
            )}
            {lens !== "me" && <p className="text-xs text-ink-3">{t("watch.compare.rhythmRule")}</p>}
          </div>
        </div>
      </section>
    </div>
  );
}
