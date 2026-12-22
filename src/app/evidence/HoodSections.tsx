"use client";
/** Evidence page sections from snapshots (external hospitals, textbook criteria) and the failure gallery index
 * (GET /v1/failures). Every number comes from src/lib/cardiosense/hood/data (scripts/make-hood-data.mjs) or the API. */
import Link from "next/link";
import external from "@/lib/cardiosense/hood/data/external.json";
import criteria from "@/lib/cardiosense/hood/data/criteria.json";
import type { FailureIndex } from "@/lib/cardiosense/hood/api";
import { f2, f3, int, pc } from "@/lib/cardiosense/hood/format";
import { slugFor } from "@/lib/cardiosense/findings/slug";
import { WITH_CARE } from "@/components/reading/Criteria";
import { ErrorState, Working } from "@/components/system/States";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { MoreRows, useMore } from "./MoreRows";
import { Whisker } from "./Whisker";

export const SERVED_ORDER = ["georgia_us", "cpsc2018_china", "chapman_shaoxing_china", "ningbo_china", "sph_shandong_china"] as const;
type Served = { n_files: number; answered: number; macro_auc_answered: number; statements_mapped: number };

export function ExternalSection() {
  const t = useT();
  const served = external.served as Record<string, Served>, home = external.ptbxl_fold10.macro_auc;
  const cq = external.chongqing.targets;
  return (
    <section aria-labelledby="ext-h" className="ev-sec">
      <div className="ev-head">
        <h2 id="ext-h" className="display-m">{t("hood.ev.ext.title")}</h2>
        <p className="lede">{t("hood.ev.ext.lead")}</p>
      </div>
      <div className="ev-abroad">
        <div>
          <div className="tbl" tabIndex={0} role="region" aria-label={t("hood.ev.ext.title")}>
            <table style={{ minWidth: 640 }}>
              <thead><tr>
                <th scope="col">{t("hood.ev.ext.cols.place")}</th><th scope="col">{t("hood.ev.ext.cols.auc")}</th>
                <th scope="col">{t("hood.ev.ext.cols.records")}</th><th scope="col">{t("hood.ev.ext.cols.answered")}</th><th scope="col">{t("hood.ev.ext.cols.mapped")}</th>
              </tr></thead>
              <tbody>
                {SERVED_ORDER.filter((k) => served[k]).map((k) => (
                  <tr key={k}>
                    <th scope="row">{t(`hood.data.sites.${k}`)}<small>{t(`hood.data.places.${k}`)}</small></th>
                    <td className="n"><span className="ev-cell"><b>{f3(served[k].macro_auc_answered)}</b><Whisker v={served[k].macro_auc_answered} min={0.8} max={1} mark={home} /></span></td>
                    <td className="n">{int(served[k].n_files)}</td><td className="n">{pc(served[k].answered)}</td><td className="n">{served[k].statements_mapped}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="ev-foot">The tick on each line is the score at home, on PTB-XL: {f3(home)}.</p>
        </div>
        <div className="ev-aside">
          <p className="cal ev-warn">{t("hood.ev.ext.acs", { stemi: f2(cq.STEMI.any_infarct), nstemi: f2(cq.NSTEMI.any_infarct) })}</p>
          <p>{t("hood.ev.ext.code", { n: int(external.code_test.n), auc: f3(external.code_test.macro_auc), k: external.code_test.statements })}</p>
          <p><Link href="/data" className="pen-link">{t("hood.ev.ext.more")}</Link></p>
        </div>
      </div>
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
  const more = useMore(Object.entries(f10), 8);
  const cell = (v?: number | null, c?: [number, number] | null) => (
    <td className="n"><span className="ev-cell"><b>{f2(v)}</b><Whisker v={v} lo={c?.[0]} hi={c?.[1]} min={0} max={1} /></span>{c && <small> ({f2(c[0])}–{f2(c[1])})</small>}</td>
  );
  return (
    <section aria-labelledby="crit-h" className="ev-sec">
      <div className="ev-head">
        <h2 id="crit-h" className="display-m">{t("hood.ev.crit.title")}</h2>
        <p className="lede">{t(`hood.ev.crit.lead.${lens}`, { n: int(criteria.folds["10"].n_records), boot: int(criteria.bootstrap) })}</p>
      </div>
      <div className="tbl" tabIndex={0} role="region" aria-label={t("hood.ev.crit.title")}>
        <table style={{ minWidth: 820 }}>
          <thead><tr>
            <th scope="col">{t("hood.ev.crit.cols.rule")}</th><th scope="col">{t("hood.ev.crit.cols.pos")}</th><th scope="col">{t("hood.ev.crit.cols.sens")}</th>
            <th scope="col">{t("hood.ev.crit.cols.ppv")}</th><th scope="col">{t("hood.ev.crit.cols.spec")}</th>
            {lens === "clinician" && <th scope="col">{t("hood.ev.crit.cols.f9")}</th>}
          </tr></thead>
          <tbody>
            {more.rows.map(([id, r]) => {
              const labelled = (r.statements ?? []).length > 0;
              return (
                <tr key={id}>
                  <th scope="row">
                    {r.name}{lens !== "me" && labelled && <small className="n">{r.statements!.join(", ")}</small>}
                    {WITH_CARE.test(id) && <small data-care title={t("hood.ev.crit.careHint")}>{t("hood.ev.crit.care")}</small>}
                  </th>
                  {labelled ? (
                    <>
                      <td className="n">{r.n_positive}</td>{cell(r.sensitivity, r.sensitivity_ci95)}{cell(r.ppv, r.ppv_ci95)}<td className="n">{f3(r.specificity)}</td>
                      {lens === "clinician" && <td className="n">{f2(f9[id]?.sensitivity)} / {f2(f9[id]?.ppv)}</td>}
                    </>
                  ) : <td colSpan={lens === "clinician" ? 5 : 4}><small>{t("hood.ev.crit.noLabel")}</small></td>}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <MoreRows more={more} what="rules" />
    </section>
  );
}

/** The failures, finding by finding: what share of the ECGs that had it were caught, left open or missed. */
export function GallerySection({ index, failed, retry }: { index: FailureIndex | null; failed?: unknown; retry?: () => void }) {
  const t = useT();
  const rows = index ? [...index.statements].sort((a, b) => a.name.localeCompare(b.name)) : [];
  return (
    <section aria-labelledby="gal-h" className="ev-sec" id="gallery">
      <div className="ev-head">
        <h2 id="gal-h" className="display-m">{t("hood.ev.gal.title")}</h2>
        <p className="lede">{t("hood.ev.gal.lead")}</p>
      </div>
      {failed ? <ErrorState error={failed} onRetry={retry} /> : !index ? <Working label={t("hood.ev.gal.loading")} /> : (
        <>
          <p className="ev-key" aria-hidden><span data-k="caught">caught</span><span data-k="cant">can&rsquo;t tell</span><span data-k="missed">missed</span></p>
          <ul className="ev-gal">
            {rows.map((s) => {
              const caught = s.positives - s.counts.missed - s.counts.cant_tell_positives;
              return (
                <li key={s.code}>
                  <Link href={`/evidence/${slugFor(s.code)}`}>
                    <b>{s.name}</b>
                    <span className="ev-share" aria-hidden data-none={!s.positives || undefined}>
                      {([["caught", caught], ["cant", s.counts.cant_tell_positives], ["missed", s.counts.missed]] as const).map(([k, v]) => v > 0 && <i key={k} data-k={k} style={{ flexGrow: v }} />)}
                    </span>
                    <small>{s.no_test_positives && !s.counts.false_alarms ? t("hood.ev.gal.none") : t("hood.ev.gal.counts", { m: s.counts.missed, f: s.counts.false_alarms, c: s.counts.cant_tell_positives })}</small>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

/** The other "under the hood" rooms, from the evidence page's opening. */
export function HoodLinks() {
  const t = useT();
  const links: [string, string][] = [["/see/map", t("hood.nav.map")], ["#gallery", t("hood.nav.gallery")], ["/research", t("hood.nav.research")], ["/data", t("hood.nav.data")], ["/lab/break-it", "Break it yourself"]];
  return <nav aria-label={t("hood.nav.label")} className="ev-links">{links.map(([href, name]) => <Link key={href} href={href} className="pen-link">{name}</Link>)}</nav>;
}
