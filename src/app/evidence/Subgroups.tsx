"use client";
/** Evidence by sex and age band (GET /v1/evidence/subgroups): macro AUC per group with intervals and n, the women vs
 * men difference on shared findings, every finding by group with "too few" flags, and calibration per finding group. */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { getSubgroups, type Cell, type Subgroups } from "@/lib/cardiosense/hood/api";
import { ci3, f2, f3, int, pc, signed3 } from "@/lib/cardiosense/hood/format";
import { ErrorState, Working } from "@/components/system/States";
import { Segmented } from "@/components/ui/Segmented";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";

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
    <section aria-labelledby="sub-h" className="space-y-5">
      <h2 id="sub-h" className="display-m text-ink">{t("hood.ev.sub.title")}</h2>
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
  return (
    <div className="space-y-5">
      <p className="max-w-3xl text-ink-2">
        {t(`hood.ev.sub.lead.${lens}`, { min: s.min_positives, boot: int(s.n_boot), dataset: s.dataset, model: s.model })}
      </p>
      <div className="panel space-y-2 border-l-4 border-l-heart p-5" data-testid="women-men">
        <p className="text-ink">
          {t("hood.ev.sub.womenMen", {
            k: wm.statements.length, w: f3(wm.by_group["sex:female"]?.macro_auc), m: f3(wm.by_group["sex:male"]?.macro_auc),
            d: signed3(fm.difference), lo: signed3(fm.ci95[0]), hi: signed3(fm.ci95[1]),
          })}
        </p>
        <p className="text-sm text-ink-2">{t("hood.ev.sub.womenMenWhy")}</p>
      </div>
      <p className="max-w-3xl text-sm text-ink-2">
        {t("hood.ev.sub.age", {
          k: s.common.age.statements.length, a: f3(age["age:<40"]?.macro_auc), b: f3(age["age:40-59"]?.macro_auc),
          c: f3(age["age:60-74"]?.macro_auc), d: f3(age["age:75+"]?.macro_auc),
        })}
      </p>
      <div className="relative overflow-x-auto rounded-[14px] border border-line bg-surface" tabIndex={0}>
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="border-b border-line bg-surface-2 text-xs text-ink-3">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">{t("hood.ev.sub.cols.group")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.sub.cols.n")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.sub.cols.stmts")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.sub.cols.macro")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {groups.map((g) => (
              <tr key={g}>
                <th scope="row" className="px-4 py-2.5 font-normal text-ink">{t(GROUP_KEY[g] ?? "hood.ev.sub.group.all")}</th>
                <td className="px-3 py-2.5 font-mono tabular-nums text-ink-2">{int(s.macro[g].n)}</td>
                <td className="px-3 py-2.5 font-mono tabular-nums text-ink-2">{s.macro[g].statements}</td>
                <td className="px-3 py-2.5 font-mono tabular-nums text-ink">
                  {f3(s.macro[g].macro_auc)} <span className="text-xs text-ink-3">({ci3(s.macro[g].ci95)})</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-ink-3">{t("hood.ev.sub.country")}</p>
      <PerFinding s={s} />
      <Calibration s={s} />
    </div>
  );
}

function CellView({ c }: { c: Cell | undefined }) {
  const t = useT();
  const lens = useLens();
  if (!c) return <span className="text-ink-3">–</span>;
  return (
    <span className="block">
      <span className="font-mono tabular-nums text-ink">{f3(c.auc)}</span>
      {lens !== "me" && c.auc != null && <span className="font-mono text-[11px] text-ink-3"> ({ci3(c.auc_ci95)})</span>}
      <span className={cn("block text-[11px]", c.too_few ? "text-unsure" : "text-ink-3")} title={c.too_few ? t("hood.common.tooFewHint") : undefined}>
        {t("hood.ev.sub.positives", { p: c.positives })}{c.too_few && ` · ${t("hood.common.tooFew")}`}
      </span>
      {lens === "clinician" && c.at_cutoff && c.at_cutoff.sensitivity != null && (
        <span className="block font-mono text-[11px] text-ink-3">{t("hood.ev.sub.sensSpec", { se: f2(c.at_cutoff.sensitivity), sp: f2(c.at_cutoff.specificity) })}</span>
      )}
    </span>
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
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl">
          <h3 className="font-display text-lg font-semibold text-ink">{t("hood.ev.sub.per")}</h3>
          <p className="text-sm text-ink-2">{t("hood.ev.sub.perLead")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative">
            <span className="sr-only">{t("hood.ev.sub.search")}</span>
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden />
            <input className="field w-48 py-2 pl-9 text-sm" placeholder={t("hood.ev.sub.search")} value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <Segmented label={t("hood.ev.sub.by")} value={dim} onChange={setDim} size="sm"
            options={[{ value: "sex", label: t("hood.ev.sub.bySex") }, { value: "age", label: t("hood.ev.sub.byAge") }]} />
        </div>
      </div>
      <div className="relative max-h-[560px] overflow-auto rounded-[14px] border border-line bg-surface" tabIndex={0}>
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="sticky top-0 border-b border-line bg-surface-2 text-xs text-ink-3">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">{t("hood.ev.sub.finding")}</th>
              {cols.map((g) => <th key={g} scope="col" className="px-3 py-2.5 font-medium">{t(GROUP_KEY[g])}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((x) => (
              <tr key={x.code}>
                <th scope="row" className="px-4 py-2 font-normal">
                  <span className="text-ink">{x.name}</span> <span className="font-mono text-[11px] text-ink-3">{x.code}</span>
                </th>
                {cols.map((g) => <td key={g} className="px-3 py-2 align-top"><CellView c={x.groups[g]} /></td>)}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={cols.length + 1} className="px-4 py-6 text-center text-ink-2">{t("hood.ev.sub.noMatch", { q })}</td></tr>
            )}
          </tbody>
        </table>
      </div>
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
  const W = 180;
  const P = 26;
  const x = (v: number) => P + v * (W - P - 8);
  const y = (v: number) => W - P - v * (W - P - 8);
  return (
    <div className="space-y-3">
      <div className="max-w-3xl">
        <h3 className="font-display text-lg font-semibold text-ink">{t("hood.ev.cal.title")}</h3>
        <p className="text-sm text-ink-2">{t("hood.ev.cal.lead")}</p>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {groups.map((g) => {
          const c = s.calibration[g];
          const bins = c.bins.filter((b) => b.n > 0 && b.mean_predicted != null && b.observed != null);
          const maxN = Math.max(...bins.map((b) => b.n));
          const name = t(`hood.super.${g}` as Key);
          return (
            <li key={g} className="panel p-3">
              <p className="text-sm font-medium text-ink">{name}</p>
              <svg viewBox={`0 0 ${W} ${W}`} className="mt-1 w-full" role="img" aria-label={`${name}: ${bins.map((b) => t("hood.ev.cal.bin", { lo: b.low.toFixed(1), hi: b.high.toFixed(1), p: f2(b.mean_predicted), o: f2(b.observed), n: int(b.n) })).join("; ")}`}>
                <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke="var(--line-strong)" strokeDasharray="3 3" />
                <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(0)} stroke="var(--line-strong)" />
                <line x1={x(0)} y1={y(0)} x2={x(0)} y2={y(1)} stroke="var(--line-strong)" />
                {[0, 0.5, 1].map((v) => (
                  <g key={v} fill="var(--ink-3)" fontSize="9" fontFamily="var(--font-mono)">
                    <text x={x(v)} y={W - 10} textAnchor="middle">{v}</text>
                    <text x={P - 6} y={y(v) + 3} textAnchor="end">{v}</text>
                  </g>
                ))}
                <polyline fill="none" stroke="var(--ink-2)" strokeWidth="1.5" points={bins.map((b) => `${x(b.mean_predicted!)},${y(b.observed!)}`).join(" ")} />
                {bins.map((b) => (
                  <circle key={b.low} cx={x(b.mean_predicted!)} cy={y(b.observed!)} r={2.5 + 3.5 * Math.sqrt(b.n / maxN)} fill="var(--heart)" stroke="var(--surface)" strokeWidth="1.5" />
                ))}
              </svg>
              {lens === "clinician" && <p className="mt-1 text-[11px] text-ink-3">{t("hood.ev.cal.clinician", { pairs: int(c.pairs), group: g })}</p>}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-ink-3">{t("hood.ev.cal.predicted")} → · {t("hood.ev.cal.observed")} ↑</p>
    </div>
  );
}
