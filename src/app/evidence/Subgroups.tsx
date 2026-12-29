"use client";
/** Evidence by sex and age band (GET /v1/evidence/subgroups): macro AUC per group with intervals and n, the women vs
 * men difference on shared findings, every finding by group with "too few" flags, and calibration per finding group. */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { getSubgroups, type Cell, type Subgroups } from "@/lib/cardiosense/hood/api";
import { ci3, f2, f3, int, pc, signed3 } from "@/lib/cardiosense/hood/format";
import { MoreRows, useMore } from "./MoreRows";
import { Whisker } from "./Whisker";
import { ErrorState, Working } from "@/components/system/States";
import { Segmented } from "@/components/ui/Segmented";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLens } from "@/lib/prefs/useLens";
import { facts } from "@/components/ui/facts";

export const GROUP_KEY: Record<string, Key> = {
  all: "hood.ev.sub.group.all",
  "sex:female": "hood.ev.sub.group.female",
  "sex:male": "hood.ev.sub.group.male",
  "age:<40": "hood.ev.sub.group.a0",
  "age:40-59": "hood.ev.sub.group.a40",
  "age:60-74": "hood.ev.sub.group.a60",
  "age:75+": "hood.ev.sub.group.a75",
};

export function useSubgroups() {
  const [data, setData] = useState<Subgroups | null>(null);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(() => {
    setError(null);
    setData(null);
    const ctrl = new AbortController();
    getSubgroups(ctrl.signal).then(setData).catch((e) => { if (!ctrl.signal.aborted) setError(e); });
    return () => ctrl.abort();
  }, []);
  useEffect(load, [load]);
  return { data, error, load };
}

export function SubgroupsSection() {
  const t = useT();
  const { data, error, load } = useSubgroups();
  return (
    <section aria-labelledby="sub-h" className="ev-sec">
      <h2 id="sub-h" className="display-m">{t("hood.ev.sub.title")}</h2>
      {error ? <ErrorState error={error} onRetry={load} /> : !data ? <Working label={t("hood.ev.sub.loading")} /> : <SubgroupsBody s={data} />}
    </section>
  );
}

export function SubgroupsBody({ s }: { s: Subgroups }) {
  const t = useT();
  const lens = useLens();
  const groups = ["all", ...s.dimensions.sex, ...s.dimensions.age].filter((g) => s.macro[g]);
  const wm = s.common.sex;
  const fm = wm.female_minus_male;
  const age = s.common.age.by_group;
  const women = wm.by_group["sex:female"], men = wm.by_group["sex:male"];
  return (
    <>
      <p className="lede ev-sublede">{t(`hood.ev.sub.lead.${lens}`, { min: s.min_positives, boot: int(s.n_boot), dataset: s.dataset, model: s.model })}</p>
      <div className="ev-pair">
        <dl aria-hidden>
          <div><dt>Women</dt><dd className="figure">{f3(women?.macro_auc)}</dd></div>
          <div><dt>Men</dt><dd className="figure">{f3(men?.macro_auc)}</dd></div>
        </dl>
        <div className="cal" data-testid="women-men">
          <p>
            {t("hood.ev.sub.womenMen", {
              k: wm.statements.length, w: f3(women?.macro_auc), m: f3(men?.macro_auc),
              d: signed3(fm.difference), lo: signed3(fm.ci95[0]), hi: signed3(fm.ci95[1]),
            })}
          </p>
          <p>{t("hood.ev.sub.womenMenWhy")}</p>
        </div>
      </div>
      <div className="ev-groups">
        <div ref={facts} data-stack className="tbl" tabIndex={0} role="region" aria-label={t("hood.ev.sub.cols.group")}>
          <table style={{ minWidth: 520 }}>
            <thead><tr>
              <th scope="col">{t("hood.ev.sub.cols.group")}</th><th scope="col">{t("hood.ev.sub.cols.macro")}</th><th scope="col">{t("hood.ev.sub.cols.n")}</th><th scope="col">{t("hood.ev.sub.cols.stmts")}</th>
            </tr></thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g}>
                  <th scope="row">{t(GROUP_KEY[g] ?? "hood.ev.sub.group.all")}</th>
                  <td className="n"><span className="ev-cell"><b>{f3(s.macro[g].macro_auc)}</b><Whisker v={s.macro[g].macro_auc} lo={s.macro[g].ci95?.[0]} hi={s.macro[g].ci95?.[1]} min={0.85} max={1} mark={s.macro.all?.macro_auc ?? undefined} /></span><small> ({ci3(s.macro[g].ci95)})</small></td>
                  <td className="n">{int(s.macro[g].n)}</td><td className="n">{s.macro[g].statements}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="ev-aside">
          <p>
            {t("hood.ev.sub.age", {
              k: s.common.age.statements.length, a: f3(age["age:<40"]?.macro_auc), b: f3(age["age:40-59"]?.macro_auc),
              c: f3(age["age:60-74"]?.macro_auc), d: f3(age["age:75+"]?.macro_auc),
            })}
          </p>
          <p>{t("hood.ev.sub.country")}</p>
        </div>
      </div>
      <PerFinding s={s} />
      <Calibration s={s} />
    </>
  );
}

function CellView({ c }: { c: Cell | undefined }) {
  const t = useT();
  const lens = useLens();
  if (!c) return <span className="text-ink-3">–</span>;
  return (
    <>
      <span className="n">{f3(c.auc)}</span>{lens !== "me" && c.auc != null && <small className="n"> ({ci3(c.auc_ci95)})</small>}
      <small data-few={c.too_few || undefined} title={c.too_few ? t("hood.common.tooFewHint") : undefined}>{t("hood.ev.sub.positives", { p: c.positives })}{c.too_few && ` · ${t("hood.common.tooFew")}`}</small>
      {lens === "clinician" && c.at_cutoff && c.at_cutoff.sensitivity != null && <small className="n">{t("hood.ev.sub.sensSpec", { se: f2(c.at_cutoff.sensitivity), sp: f2(c.at_cutoff.specificity) })}</small>}
    </>
  );
}

function PerFinding({ s }: { s: Subgroups }) {
  const t = useT();
  const [dim, setDim] = useState<"sex" | "age">("sex");
  const [q, setQ] = useState("");
  const cols = ["all", ...s.dimensions[dim]];
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return s.statements.filter((x) => !needle || x.name.toLowerCase().includes(needle) || x.code.toLowerCase().includes(needle));
  }, [s, q]);
  const more = useMore(rows, 8);
  return (
    <div className="ev-part">
      <h3 className="title-sub">{t("hood.ev.sub.per")}</h3>
      <p className="ev-text">{t("hood.ev.sub.perLead")}</p>
      <div className="ev-tools">
        <label className="ev-search">
          <span className="sr-only">{t("hood.ev.sub.search")}</span><Search size={16} aria-hidden />
          <input className="field" placeholder={t("hood.ev.sub.search")} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <Segmented label={t("hood.ev.sub.by")} value={dim} onChange={setDim} options={[{ value: "sex", label: t("hood.ev.sub.bySex") }, { value: "age", label: t("hood.ev.sub.byAge") }]} />
      </div>
      <div ref={facts} data-stack className="tbl" tabIndex={0} role="region" aria-label={t("hood.ev.sub.per")}>
        <table style={{ minWidth: dim === "age" ? 860 : 640 }}>
          <thead><tr><th scope="col">{t("hood.ev.sub.finding")}</th>{cols.map((g) => <th key={g} scope="col">{t(GROUP_KEY[g])}</th>)}</tr></thead>
          <tbody>
            {more.rows.map((x) => (
              <tr key={x.code}><th scope="row">{x.name}<small className="n">{x.code}</small></th>{cols.map((g) => <td key={g}><CellView c={x.groups[g]} /></td>)}</tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={cols.length + 1}>{t("hood.ev.sub.noMatch", { q })}</td></tr>}
          </tbody>
        </table>
      </div>
      <MoreRows more={more} what="findings" />
    </div>
  );
}

const CAL_GROUPS = ["NORM", "MI", "STTC", "CD", "HYP"] as const;

/** Reliability per finding group: one small chart each, predicted vs observed per 0.1 bin, dots sized by n. */
function Calibration({ s }: { s: Subgroups }) {
  const t = useT();
  const lens = useLens();
  const groups = CAL_GROUPS.filter((g) => s.calibration[g]);
  if (!groups.length) return null;
  const W = 220;
  const P = 26;
  const x = (v: number) => P + v * (W - P - 8);
  const y = (v: number) => W - P - v * (W - P - 8);
  return (
    <div className="ev-part">
      <h3 className="title-sub">{t("hood.ev.cal.title")}</h3>
      <p className="ev-text">{t("hood.ev.cal.lead")}</p>
      <ul className="ev-cal">
        {groups.map((g) => {
          const c = s.calibration[g];
          const bins = c.bins.filter((b) => b.n > 0 && b.mean_predicted != null && b.observed != null);
          const maxN = Math.max(...bins.map((b) => b.n));
          const name = t(`hood.super.${g}` as Key);
          return (
            <li key={g}>
              <p>{name}</p>
              <svg viewBox={`0 0 ${W} ${W}`} className="mt-1 w-full" role="img" aria-label={`${name}: ${bins.map((b) => t("hood.ev.cal.bin", { lo: b.low.toFixed(1), hi: b.high.toFixed(1), p: f2(b.mean_predicted), o: f2(b.observed), n: int(b.n) })).join("; ")}`}>
                <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke="var(--line-strong)" strokeDasharray="3 3" />
                <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(0)} stroke="var(--line-strong)" />
                <line x1={x(0)} y1={y(0)} x2={x(0)} y2={y(1)} stroke="var(--line-strong)" />
                {[0, 0.5, 1].map((v) => (
                  <g key={v} fill="var(--ink-3)" fontSize="11" fontFamily="var(--font-hm)">
                    <text x={x(v)} y={W - 10} textAnchor="middle">{v}</text>
                    <text x={P - 6} y={y(v) + 3} textAnchor="end">{v}</text>
                  </g>
                ))}
                <polyline fill="none" stroke="var(--ink-2)" strokeWidth="1.5" points={bins.map((b) => `${x(b.mean_predicted!)},${y(b.observed!)}`).join(" ")} />
                {bins.map((b) => (
                  <circle key={b.low} cx={x(b.mean_predicted!)} cy={y(b.observed!)} r={2.5 + 3.5 * Math.sqrt(b.n / maxN)} fill="var(--heart)" stroke="var(--bg)" strokeWidth="1.5" />
                ))}
              </svg>
              {lens === "clinician" && <p className="ev-foot">{t("hood.ev.cal.clinician", { pairs: int(c.pairs), group: g })}</p>}
            </li>
          );
        })}
      </ul>
      <p className="ev-foot">{t("hood.ev.cal.predicted")} → · {t("hood.ev.cal.observed")} ↑</p>
    </div>
  );
}
