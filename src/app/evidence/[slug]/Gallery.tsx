"use client";
/** /evidence/<slug>: the failure gallery for one finding (GET /v1/failures/{code}): confident misses, false alarms
 * and can't-tell positives, chosen by the backend's pre-registered rule; the first cases of each list carry the real
 * fold-10 trace (public/failures, scripts/make-failure-traces.mjs). */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { EcgViewer, type EcgData } from "@/components/ecg";
import { ErrorState, Working } from "@/components/system/States";
import traces from "@/lib/cardiosense/hood/data/failure-traces.json";
import { FAILURE_KINDS, REASONS, getFailures, type FailureCase, type FailureEntry, type FailureKind } from "@/lib/cardiosense/hood/api";
import { f2, f3, int } from "@/lib/cardiosense/hood/format";
import { findingFor } from "@/lib/cardiosense/findings";
import { nameFor } from "@/lib/cardiosense/findings/atlas";
import { learnHref, slugFor } from "@/lib/cardiosense/findings/slug";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { usePrefsOptional } from "@/lib/prefs/PrefsProvider";
import { cn } from "@/lib/utils";

const TRACES = traces.statements as Record<string, Partial<Record<FailureKind, number[]>>>;
export const hasTrace = (code: string, kind: FailureKind, id: number) => !!TRACES[code]?.[kind]?.includes(id);
export const tracePath = (code: string, id: number) => `/failures/${slugFor(code)}/${id}.json`;

export default function Gallery({ code }: { code: string }) {
  const t = useT();
  const [data, setData] = useState<FailureEntry | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(() => {
    setError(null);
    setData(null);
    const ctrl = new AbortController();
    getFailures(code, ctrl.signal).then(setData).catch((e) => { if (!ctrl.signal.aborted) setError(e); });
    return () => ctrl.abort();
  }, [code]);
  useEffect(load, [load]);
  const name = nameFor(code);
  return (
    <div className="space-y-8">
      <header className="max-w-3xl space-y-3">
        <Link href="/evidence#gallery" className="inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-heart">
          <ArrowLeft size={14} aria-hidden /> {t("hood.gal.back")}
        </Link>
        <p className="label-mono">{t("hood.gal.eyebrow")}</p>
        <h1 className="display-l text-ink">{t("hood.gal.title", { name })}</h1>
        {data && <Lead d={data} />}
        <p className="text-sm text-ink-3">{t("hood.gal.rule")}</p>
        {findingFor(code) && (
          <p><Link href={learnHref(code)} className="text-sm font-medium text-heart hover:underline">{t("hood.gal.atlas", { name })}</Link></p>
        )}
      </header>
      {error ? <ErrorState error={error} onRetry={load} /> : !data ? <Working label={t("hood.gal.loading")} /> : <Body d={data} />}
    </div>
  );
}

function Lead({ d }: { d: FailureEntry }) {
  const t = useT();
  const lens = useLens();
  return (
    <p className="text-ink-2">
      {t(`hood.gal.lead.${lens}`, { dataset: d.dataset, calls: d.calls, show: d.show, pre: REASONS.map((r) => t(`hood.gal.reasons.${r}`)).join(", ") })}
    </p>
  );
}

function Body({ d }: { d: FailureEntry }) {
  const t = useT();
  const lens = useLens();
  if (d.no_test_positives && !d.counts.false_alarms) return <p className="panel px-5 py-4 text-ink-2">{t("hood.gal.noPositives")}</p>;
  if (!d.has_calls) return <p className="panel px-5 py-4 text-ink-2">{t("hood.gal.noCalls")}</p>;
  return (
    <div className="space-y-10">
      <p className="panel px-5 py-4 text-sm text-ink-2" data-testid="gal-stats">
        {t("hood.gal.stats", {
          pos: int(d.positives), m: int(d.counts.missed), c: int(d.counts.cant_tell_positives), f: int(d.counts.false_alarms),
          neg: int(d.negatives_answered ?? d.n - d.positives),
        })}
      </p>
      {FAILURE_KINDS.map((k) => <KindList key={k} d={d} kind={k} />)}
      {lens !== "me" && <ReasonCounts d={d} />}
    </div>
  );
}

function KindList({ d, kind }: { d: FailureEntry; kind: FailureKind }) {
  const t = useT();
  const cases = d.cases[kind] ?? [];
  const total = d.counts[kind];
  return (
    <section aria-labelledby={`k-${kind}`} className="space-y-3">
      <div>
        <h2 id={`k-${kind}`} className="display-m text-ink">{t(`hood.gal.kind.${kind}.title`)} <span className="font-mono text-base text-ink-3">{int(total)}</span></h2>
        <p className="text-sm text-ink-2">{t(`hood.gal.kind.${kind}.about`)}</p>
      </div>
      {cases.length === 0 ? (
        <p className="text-sm text-ink-3">{t("hood.gal.empty")}</p>
      ) : (
        <>
          <ul className="grid gap-3 md:grid-cols-2">
            {cases.map((c) => <CaseCard key={c.ecg_id} code={d.code} kind={kind} c={c} rare={d.rare_below_train_positives} />)}
          </ul>
          {total > cases.length && <p className="text-xs text-ink-3">{t("hood.gal.shown", { shown: cases.length, total: int(total) })}</p>}
        </>
      )}
    </section>
  );
}

type Load = { k: "idle" } | { k: "loading" } | { k: "ok"; data: EcgData } | { k: "error" };

function CaseCard({ code, kind, c, rare }: { code: string; kind: FailureKind; c: FailureCase; rare: number }) {
  const t = useT();
  const lens = useLens();
  const dark = usePrefsOptional()?.resolvedTheme === "dark";
  const [open, setOpen] = useState(false);
  const [load, setLoad] = useState<Load>({ k: "idle" });
  const traced = hasTrace(code, kind, c.ecg_id);
  const fetchTrace = useCallback(() => {
    setLoad({ k: "loading" });
    fetch(tracePath(code, c.ecg_id))
      .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((doc: { ecg: EcgData }) => setLoad({ k: "ok", data: doc.ecg }))
      .catch(() => setLoad({ k: "error" }));
  }, [code, c.ecg_id]);
  useEffect(() => { if (open && load.k === "idle") fetchTrace(); }, [open, load.k, fetchTrace]);
  const sex = c.sex === "female" ? t("hood.gal.female") : c.sex === "male" ? t("hood.gal.male") : t("hood.gal.unknownSex");
  const call = c.call === "likely" ? "likely" : c.call === "unlikely" ? "unlikely" : "cant";
  const labels = Object.entries(c.labels).sort((a, b) => b[1] - a[1]);
  return (
    <li className={cn("panel space-y-2 p-4 text-sm", open && "md:col-span-2")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-mono text-xs text-ink-3">{t("hood.gal.record", { id: c.ecg_id })} · {t("hood.gal.who", { sex, age: c.age == null ? "–" : t("hood.gal.years", { age: c.age }) })}</p>
        <span className="chip">{t(`hood.gal.call.${call}`)}</span>
      </div>
      <p className="text-ink">
        <span className="text-ink-3">{t("hood.gal.reason")}: </span>
        <span title={t(`hood.gal.reasonHelp.${c.reason}`, { n: rare })}>{t(`hood.gal.reasons.${c.reason}`)}</span>
        {lens !== "me" && c.reasons.length > 1 && <span className="text-ink-3"> (+ {c.reasons.slice(1).map((r) => t(`hood.gal.reasons.${r}`)).join(", ")})</span>}
      </p>
      {lens !== "me" && <p className="text-xs text-ink-3">{t(`hood.gal.reasonHelp.${c.reason}`, { n: rare })}</p>}
      <p className="font-mono text-xs text-ink-2">{t("hood.gal.p", { p: f3(c.p), c: f3(c.cutoff) })}</p>
      <div>
        <p className="text-xs text-ink-3">{t("hood.gal.labels")}</p>
        <p className="text-ink-2">
          {labels.map(([l, lik], i) => (
            <span key={l}>
              {i ? ", " : ""}
              {findingFor(l) ? <Link href={learnHref(l)} className={cn("underline decoration-line-strong underline-offset-2 hover:text-heart", l === code && "font-medium text-ink")}>{nameFor(l)}</Link> : nameFor(l)}
              {lens === "clinician" && lik > 0 && <span className="font-mono text-[11px] text-ink-3"> {t("hood.gal.likelihood", { l: lik })}</span>}
            </span>
          ))}
        </p>
      </div>
      {lens !== "me" && (
        <p className="text-xs text-ink-3">
          {t("hood.gal.quality", { v: c.quality.verdict ?? "–" })}
          {c.routed_mV != null && <> · {t("hood.gal.routed", { mv: f2(c.routed_mV) })}</>}
        </p>
      )}
      {traced ? (
        <div className="space-y-2 pt-1">
          <button type="button" className="btn-secondary" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? t("hood.gal.hideTrace") : t("hood.gal.trace")}
          </button>
          {open && (load.k === "ok" ? (
            <EcgViewer data={load.data} title={t("hood.gal.record", { id: c.ecg_id })} theme={dark ? "dark" : "light"} maxHeight={520} />
          ) : load.k === "error" ? (
            <div role="alert" className="text-ink-2">
              <p>{t("hood.gal.traceFailed")}</p>
              <button type="button" className="btn-secondary mt-2" onClick={fetchTrace}>{t("hood.common.retry")}</button>
            </div>
          ) : (
            <p role="status" className="text-ink-3">{t("hood.gal.traceLoading")}</p>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-ink-3">{t("hood.gal.noTrace")}</p>
      )}
    </li>
  );
}

function ReasonCounts({ d }: { d: FailureEntry }) {
  const t = useT();
  return (
    <section aria-labelledby="rc-h" className="space-y-2">
      <h2 id="rc-h" className="font-display text-lg font-semibold text-ink">{t("hood.gal.reasonCounts")}</h2>
      <div className="relative overflow-x-auto rounded-[14px] border border-line bg-surface" tabIndex={0}>
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="border-b border-line bg-surface-2 text-xs text-ink-3">
            <tr>
              <th scope="col" className="px-4 py-2 font-medium">{t("hood.gal.reason")}</th>
              {FAILURE_KINDS.map((k) => <th key={k} scope="col" className="px-3 py-2 font-medium">{t(`hood.gal.kind.${k}.title`)}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {REASONS.map((r) => (
              <tr key={r}>
                <th scope="row" className="px-4 py-2 font-normal text-ink">{t(`hood.gal.reasons.${r}`)}</th>
                {FAILURE_KINDS.map((k) => <td key={k} className="px-3 py-2 font-mono tabular-nums text-ink-2">{d.reason_counts[k]?.[r] ?? 0}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
