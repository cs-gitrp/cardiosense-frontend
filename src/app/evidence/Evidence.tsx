"use client";
import { HeartAgeEvidence } from "@/components/age/HeartAgeEvidence";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { getModels } from "@/lib/cardiosense/client";
import { SCENARIO_COPY, auc, modelLabel, pct } from "@/lib/cardiosense/reading";
import type { ModelInfo, StatementEvidence } from "@/lib/cardiosense/types";
import { ErrorState, Working } from "@/components/system/States";
import { Segmented } from "@/components/ui/Segmented";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLens } from "@/lib/prefs/useLens";
import { slugFor } from "@/lib/cardiosense/findings/slug";
import { SubgroupsSection } from "./Subgroups";
import { CriteriaSection, ExternalSection, GallerySection, HoodLinks } from "./HoodSections";

type T = ReturnType<typeof useT>;

/** What each served model is for, in plain words, from its role and input spec (English; the page uses roleText). */
export function roleCopy(m: ModelInfo): string {
  if (m.route) {
    return `Takes over from the ${modelLabel(m.route.replaces).toLowerCase()} when an ECG's baseline wanders by more than ${m.route.above.toFixed(2)} mV (about half of the PTB-XL test ECGs do).`;
  }
  if (m.role === "primary") return `Reads full 12-lead recordings of ${m.input.min_seconds} s or more. The first choice for every ECG it can read.`;
  if (m.input.accepts_missing) return "Reads recordings with leads missing: a 3×4 printout, the six limb leads, or a single lead.";
  return `Reads full 12-lead recordings from ${m.input.min_seconds} s, when the full model can't (shorter strips).`;
}

const kindOf = (m: ModelInfo) => (m.route ? "routed" : m.role === "primary" ? "primary" : m.input.accepts_missing ? "missing" : "short");

export function roleText(m: ModelInfo, t: T): string {
  const k = kindOf(m);
  return t(`hood.ev.models.role.${k}`, { model: m.route ? modelLabel(m.route.replaces).toLowerCase() : "", mv: m.route ? m.route.above.toFixed(2) : "", s: m.input.min_seconds });
}

const ORDER = (m: ModelInfo) => (m.route ? 3 : m.role === "primary" ? 0 : m.input.accepts_missing ? 2 : 1);
const scenarioText = (k: string, t: T) => (k in SCENARIO_COPY ? t(`hood.ev.models.scenario.${k}` as Key) : k);

function ModelCard({ m, selected, onSelect }: { m: ModelInfo; selected: boolean; onSelect: () => void }) {
  const t = useT();
  const lens = useLens();
  const ci = m.test.macro_auc_ci95;
  const singles = Object.entries(m.test.single_model_macro_auc ?? {});
  const scenarios = Object.entries(m.test.by_scenario ?? {});
  return (
    <article className={cn("panel flex flex-col p-5 transition", selected && "border-ink shadow-2")}>
      <p className="label-mono">{t(`hood.ev.models.kind.${kindOf(m)}`)}</p>
      <h2 className="mt-1 font-display text-lg font-semibold text-ink">{modelLabel(m.name)}</h2>
      <p className="mt-1 text-sm text-ink-2">{roleText(m, t)}</p>
      <div className="mt-4 flex items-baseline gap-2">
        <span className="font-mono text-3xl tabular-nums text-ink">{auc(m.test.macro_auc)}</span>
        <span className="text-sm text-ink-2">{t("hood.ev.models.macro")}</span>
      </div>
      {ci && <p className="font-mono text-xs text-ink-3">{t("hood.common.ci", { lo: auc(ci.low), hi: auc(ci.high) })}</p>}
      {lens !== "me" && (
        <ul className="mt-3 space-y-1 text-sm text-ink-2">
          {m.test.ece != null && <li>{t("hood.ev.models.ece")} <span className="font-mono text-ink">{m.test.ece.toFixed(3)}</span></li>}
          {singles.length > 1 && singles.map(([k, v]) => <li key={k}>{t("hood.ev.models.alone", { name: k })} <span className="font-mono text-ink">{auc(v)}</span></li>)}
          {m.test.combination_gain && (
            <li>
              {t("hood.ev.models.gain")} <span className="font-mono text-ink">+{m.test.combination_gain.macro_auc_gain.toFixed(3)}</span>{" "}
              <span className="font-mono text-xs text-ink-3">{t("hood.ev.models.gainCi", { lo: m.test.combination_gain.ci95[0].toFixed(3), hi: m.test.combination_gain.ci95[1].toFixed(3) })}</span>
            </li>
          )}
          {scenarios.map(([k, v]) => (
            <li key={k}>{t("hood.ev.models.from", { scenario: scenarioText(k, t) })}: <span className="font-mono text-ink">{auc(v.macro_auc)}</span></li>
          ))}
          {m.route?.evidence && (
            <li>{t("hood.ev.models.wander", { mv: 2, routed: auc(m.route.evidence.auc_routed), served: auc(m.route.evidence.auc_served) })}</li>
          )}
        </ul>
      )}
      <button type="button" className={cn("mt-auto pt-4 text-left text-sm font-medium", selected ? "text-ink" : "text-heart hover:underline")} onClick={onSelect} aria-pressed={selected}>
        {selected ? t("hood.ev.models.shown") : t("hood.ev.models.show", { n: m.statements.length })}
      </button>
    </article>
  );
}

type SortKey = "name" | "auc" | "positives";

function StatementTable({ m }: { m: ModelInfo }) {
  const t = useT();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortKey>("auc");
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const r = m.statements.filter((s) => !needle || s.name.toLowerCase().includes(needle) || s.code.toLowerCase().includes(needle));
    // a perfect AUC from one or two positive test ECGs says little: those rank after the statements with real evidence
    const few = (s: StatementEvidence) => ((s.test?.positives ?? 0) < 10 ? 1 : 0);
    const key = (s: StatementEvidence) => sort === "auc" ? -(s.test?.auc ?? -1) : sort === "positives" ? -(s.test?.positives ?? 0) : 0;
    if (sort === "name") return [...r].sort((a, b) => a.name.localeCompare(b.name));
    return [...r].sort((a, b) => (sort === "auc" ? few(a) - few(b) : 0) || key(a) - key(b));
  }, [m, q, sort]);
  const n = m.statements.find((s) => s.test)?.test?.n;
  return (
    <section className="space-y-3" aria-labelledby="stmt-h">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-2xl">
          <h2 id="stmt-h" className="font-display text-xl font-semibold text-ink">{t("hood.ev.table.title", { model: modelLabel(m.name) })}</h2>
          <p className="text-sm text-ink-2">
            {t("hood.ev.table.lead", { dataset: m.test.dataset, n: n ? n.toLocaleString("en-US") : "–", rule: m.threshold_rule ?? t("hood.ev.table.ruleDefault") })}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative">
            <span className="sr-only">{t("hood.ev.table.find")}</span>
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden />
            <input className="field w-52 py-2 pl-9 text-sm" placeholder={t("hood.ev.table.find")} value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <Segmented label={t("hood.ev.table.sort")} value={sort} onChange={setSort} size="sm" options={[
            { value: "auc", label: t("hood.ev.table.sortAuc") },
            { value: "positives", label: t("hood.ev.table.sortPos") },
            { value: "name", label: t("hood.ev.table.sortName") },
          ]} />
        </div>
      </div>
      <div className="relative overflow-x-auto rounded border border-line bg-surface" tabIndex={0}>
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-line bg-surface-2 text-xs text-ink-3">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">{t("hood.ev.table.statement")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.table.auc")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.table.examples")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.table.sens")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.table.spec")}</th>
              <th scope="col" className="px-3 py-2.5 font-medium">{t("hood.ev.table.ppv")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((s) => {
              const r = s.test;
              const few = (r?.positives ?? 0) < 10;
              return (
                <tr key={s.code}>
                  <td className="px-4 py-2.5">
                    <span className="text-ink">{s.name}</span> <span className="font-mono text-[11px] text-ink-3">{s.code}</span>{" "}
                    <Link href={`/evidence/${slugFor(s.code)}`} className="text-xs text-ink-3 underline decoration-line-strong underline-offset-2 hover:text-heart">{t("hood.ev.table.misreads")}</Link>
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-ink">
                    {auc(r?.auc)}{r?.auc_ci95 && <span className="text-xs text-ink-3"> ({auc(r.auc_ci95[0])}–{auc(r.auc_ci95[1])})</span>}
                  </td>
                  <td className={cn("px-3 py-2.5 font-mono tabular-nums", few ? "text-unsure" : "text-ink-2")} title={few ? t("hood.common.tooFewHint") : undefined}>
                    {r ? r.positives : "–"}{few && r && <span className="sr-only"> ({t("hood.common.tooFew")})</span>}
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-ink-2">{s.threshold == null ? t("hood.ev.table.noCut") : pct(r?.sensitivity)}</td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-ink-2">{s.threshold == null ? "" : pct(r?.specificity)}</td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-ink-2">{s.threshold == null ? "" : pct(r?.ppv)}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-ink-2">{t("hood.ev.table.noMatch", { q })}</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-ink-3">{t("hood.ev.table.foot")}</p>
    </section>
  );
}

export default function Evidence() {
  const t = useT();
  const lens = useLens();
  const [models, setModels] = useState<ModelInfo[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const load = useCallback(() => {
    setError(null);
    setModels(null);
    getModels().then((m) => setModels([...m].sort((a, b) => ORDER(a) - ORDER(b)))).catch(setError);
  }, []);
  useEffect(load, [load]);
  const selected = models?.find((m) => m.name === chosen) ?? models?.[0];
  const primary = models?.[0];

  return (
    <div className="space-y-12">
      <header className="max-w-3xl space-y-3">
        <p className="label-mono">{t("hood.nav.label")}</p>
        <h1 className="display-l text-ink">{t("hood.ev.title")}</h1>
        <p className="text-ink-2">{t(`hood.ev.lead.${lens}`, { min: 10 })}</p>
        <HoodLinks />
        <p><Link href="/lab/break-it" className="text-sm font-medium text-heart hover:underline">{t("breakit.tryIt")}</Link></p>
      </header>
      {error ? (
        <ErrorState error={error} onRetry={load} />
      ) : !models ? (
        <Working label={t("hood.ev.models.loading")} />
      ) : (
        <div className="space-y-8">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {models.map((m) => (
              <ModelCard key={m.name} m={m} selected={selected?.name === m.name} onSelect={() => setChosen(m.name)} />
            ))}
          </div>
          {selected && <StatementTable m={selected} />}
          {primary && (
            <section className="rounded border border-line bg-surface-2 px-5 py-4 text-sm text-ink-2">
              <p className="font-medium text-ink">{primary.intended_use}</p>
              {primary.limitations && <ul className="mt-2 list-disc space-y-1 pl-5">{primary.limitations.map((l) => <li key={l}>{l}</li>)}</ul>}
            </section>
          )}
        </div>
      )}
      <SubgroupsSection />
      <ExternalSection />
      <CriteriaSection />
      <HeartAgeEvidence />
      <GallerySection />
    </div>
  );
}
