"use client";
/** Evidence page sections from snapshots (external hospitals, textbook criteria) and the failure gallery index
 * (GET /v1/failures). Every number comes from src/lib/cardiosense/hood/data (scripts/make-hood-data.mjs) or the API. */
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import external from "@/lib/cardiosense/hood/data/external.json";
import criteria from "@/lib/cardiosense/hood/data/criteria.json";
import { getFailureIndex, type FailureIndex } from "@/lib/cardiosense/hood/api";
import { f2, f3, int, pc } from "@/lib/cardiosense/hood/format";
import { slugFor } from "@/lib/cardiosense/findings/slug";
import { WITH_CARE } from "@/components/reading/Criteria";
import { ErrorState, Working } from "@/components/system/States";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLens } from "@/lib/prefs/useLens";

export const SERVED_ORDER = ["georgia_us", "cpsc2018_china", "chapman_shaoxing_china", "ningbo_china", "sph_shandong_china"] as const;
type Served = { n_files: number; answered: number; macro_auc_answered: number; statements_mapped: number };

export function ExternalSection() {
  const t = useT();
  const served = external.served as Record<string, Served>;
  const cq = external.chongqing.targets;
  return (
    <section aria-labelledby="ext-h" className="space-y-4">
      <h2 id="ext-h" className="display-m text-ink">{t("hood.ev.ext.title")}</h2>
      <p className="max-w-3xl text-ink-2">{t("hood.ev.ext.lead")}</p>
      <div className="relative overflow-x-auto rounded-[14px] border border-line bg-surface" tabIndex={0}>
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead className="border-b border-line bg-surface-2 text-xs text-ink-3">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">{t("hood.ev.ext.cols.place")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.ext.cols.records")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.ext.cols.answered")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.ext.cols.auc")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.ext.cols.mapped")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {SERVED_ORDER.filter((k) => served[k]).map((k) => (
              <tr key={k}>
                <th scope="row" className="px-4 py-2.5 font-normal">
                  <span className="text-ink">{t(`hood.data.sites.${k}`)}</span>
                  <span className="block text-xs text-ink-3">{t(`hood.data.places.${k}`)}</span>
                </th>
                <td className="px-3 py-2.5 font-mono tabular-nums text-ink-2">{int(served[k].n_files)}</td>
                <td className="px-3 py-2.5 font-mono tabular-nums text-ink-2">{pc(served[k].answered)}</td>
                <td className="px-3 py-2.5 font-mono tabular-nums text-ink">{f3(served[k].macro_auc_answered)}</td>
                <td className="px-3 py-2.5 font-mono tabular-nums text-ink-2">{served[k].statements_mapped}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="space-y-2 text-sm text-ink-2">
        <li>{t("hood.ev.ext.code", { n: int(external.code_test.n), auc: f3(external.code_test.macro_auc), k: external.code_test.statements })}</li>
        <li className="text-ink">{t("hood.ev.ext.acs", { stemi: f2(cq.STEMI.any_infarct), nstemi: f2(cq.NSTEMI.any_infarct) })}</li>
      </ul>
      <Link href="/data" className="inline-flex items-center gap-1.5 text-sm font-medium text-heart hover:underline">
        {t("hood.ev.ext.more")} <ArrowRight size={14} aria-hidden />
      </Link>
    </section>
  );
}

type Rule = {
  name: string; statements?: string[]; n_positive?: number; sensitivity?: number | null; sensitivity_ci95?: [number, number] | null;
  specificity?: number | null; ppv?: number | null; ppv_ci95?: [number, number] | null;
};

export function CriteriaSection() {
  const t = useT();
  const lens = useLens();
  const f10 = criteria.folds["10"].rules as unknown as Record<string, Rule>;
  const f9 = (criteria.folds as unknown as Record<string, { rules: Record<string, Rule> }>)["9"]?.rules ?? {};
  const ci = (c?: [number, number] | null) => (c ? ` (${f2(c[0])}–${f2(c[1])})` : "");
  return (
    <section aria-labelledby="crit-h" className="space-y-4">
      <h2 id="crit-h" className="display-m text-ink">{t("hood.ev.crit.title")}</h2>
      <p className="max-w-3xl text-ink-2">
        {t(`hood.ev.crit.lead.${lens}`, { n: int(criteria.folds["10"].n_records), boot: int(criteria.bootstrap) })}
      </p>
      <div className="relative max-h-[560px] overflow-auto rounded-[14px] border border-line bg-surface" tabIndex={0}>
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="sticky top-0 border-b border-line bg-surface-2 text-xs text-ink-3">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">{t("hood.ev.crit.cols.rule")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.crit.cols.pos")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.crit.cols.sens")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.crit.cols.spec")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.crit.cols.ppv")}</th>
              {lens === "clinician" && <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.crit.cols.f9")}</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {Object.entries(f10).map(([id, r]) => {
              const care = WITH_CARE.test(id);
              const labelled = (r.statements ?? []).length > 0;
              return (
                <tr key={id}>
                  <th scope="row" className="px-4 py-2 font-normal">
                    <span className="text-ink">{r.name}</span>
                    {lens !== "me" && labelled && <span className="font-mono text-[11px] text-ink-3"> {r.statements!.join(", ")}</span>}
                    {care && <span className="block text-[11px] text-unsure" title={t("hood.ev.crit.careHint")}>{t("hood.ev.crit.care")}</span>}
                  </th>
                  {labelled ? (
                    <>
                      <td className="px-3 py-2 font-mono tabular-nums text-ink-2">{r.n_positive}</td>
                      <td className="px-3 py-2 font-mono tabular-nums text-ink">{f2(r.sensitivity)}<span className="text-xs text-ink-3">{ci(r.sensitivity_ci95)}</span></td>
                      <td className="px-3 py-2 font-mono tabular-nums text-ink-2">{f3(r.specificity)}</td>
                      <td className="px-3 py-2 font-mono tabular-nums text-ink">{f2(r.ppv)}<span className="text-xs text-ink-3">{ci(r.ppv_ci95)}</span></td>
                      {lens === "clinician" && <td className="px-3 py-2 font-mono tabular-nums text-ink-3">{f2(f9[id]?.sensitivity)} / {f2(f9[id]?.ppv)}</td>}
                    </>
                  ) : (
                    <td colSpan={lens === "clinician" ? 5 : 4} className="px-3 py-2 text-ink-3">{t("hood.ev.crit.noLabel")}</td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function GallerySection() {
  const t = useT();
  const [data, setData] = useState<FailureIndex | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(() => {
    setError(null);
    setData(null);
    const ctrl = new AbortController();
    getFailureIndex(ctrl.signal).then(setData).catch((e) => { if (!ctrl.signal.aborted) setError(e); });
    return () => ctrl.abort();
  }, []);
  useEffect(load, [load]);
  return (
    <section aria-labelledby="gal-h" className="space-y-4" id="gallery">
      <h2 id="gal-h" className="display-m text-ink">{t("hood.ev.gal.title")}</h2>
      <p className="max-w-3xl text-ink-2">{t("hood.ev.gal.lead")}</p>
      {error ? <ErrorState error={error} onRetry={load} /> : !data ? <Working label={t("hood.ev.gal.loading")} /> : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[...data.statements].sort((a, b) => a.name.localeCompare(b.name)).map((s) => (
            <li key={s.code}>
              <Link href={`/evidence/${slugFor(s.code)}`} className="panel flex h-full flex-col px-4 py-3 text-sm transition-colors hover:border-line-strong"
>
                <span className="text-ink">{s.name} <span className="font-mono text-[11px] text-ink-3">{s.code}</span></span>
                <span className="mt-0.5 font-mono text-[11px] text-ink-3">
                  {s.no_test_positives && !s.counts.false_alarms ? t("hood.ev.gal.none")
                    : t("hood.ev.gal.counts", { m: s.counts.missed, f: s.counts.false_alarms, c: s.counts.cant_tell_positives })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Links to the other "under the hood" rooms, for the evidence header. */
export function HoodLinks() {
  const t = useT();
  const links: [string, Key][] = [["/see/map", "hood.nav.map"], ["#gallery", "hood.nav.gallery"], ["/research", "hood.nav.research"], ["/data", "hood.nav.data"]];
  return (
    <nav aria-label={t("hood.nav.label")} className="flex flex-wrap gap-2">
      {links.map(([href, key]) => (
        <Link key={href} href={href} className="chip hover:text-ink">{t(key)}</Link>
      ))}
    </nav>
  );
}
