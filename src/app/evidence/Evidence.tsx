"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { getModels } from "@/lib/cardiosense/client";
import { SCENARIO_COPY, auc, modelLabel, pct } from "@/lib/cardiosense/reading";
import type { ModelInfo, StatementEvidence } from "@/lib/cardiosense/types";
import { ErrorState, Working } from "@/components/system/States";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n/useT";

/** What each served model is for, in plain words, from its role and input spec. */
export function roleCopy(m: ModelInfo): string {
  if (m.route) {
    return `Takes over from the ${modelLabel(m.route.replaces).toLowerCase()} when an ECG's baseline wanders by more than ${m.route.above.toFixed(2)} mV (about half of the PTB-XL test ECGs do).`;
  }
  if (m.role === "primary") return `Reads full 12-lead recordings of ${m.input.min_seconds} s or more. The first choice for every ECG it can read.`;
  if (m.input.accepts_missing) return "Reads recordings with leads missing: a 3×4 printout, the six limb leads, or a single lead.";
  return `Reads full 12-lead recordings from ${m.input.min_seconds} s, when the full model can't (shorter strips).`;
}

const ORDER = (m: ModelInfo) => (m.route ? 3 : m.role === "primary" ? 0 : m.input.accepts_missing ? 2 : 1);

function ModelCard({ m, selected, onSelect }: { m: ModelInfo; selected: boolean; onSelect: () => void }) {
  const ci = m.test.macro_auc_ci95;
  const singles = Object.entries(m.test.single_model_macro_auc ?? {});
  const scenarios = Object.entries(m.test.by_scenario ?? {});
  return (
    <article className={cn("flex flex-col rounded-2xl border bg-surface p-5 transition", selected ? "border-text shadow-sm" : "border-border")}>
      <p className="text-xs font-medium uppercase tracking-wider text-text-subtle">{m.route ? "Routed" : m.role === "primary" ? "First choice" : m.input.accepts_missing ? "Missing leads" : "Short recordings"}</p>
      <h3 className="mt-1 font-display text-lg font-semibold text-text">{modelLabel(m.name)}</h3>
      <p className="mt-1 text-sm text-text-muted">{roleCopy(m)}</p>
      <div className="mt-4 flex items-baseline gap-2">
        <span className="font-mono text-3xl tabular-nums text-text">{auc(m.test.macro_auc)}</span>
        <span className="text-sm text-text-muted">macro AUC</span>
      </div>
      {ci && <p className="font-mono text-xs text-text-subtle">95% CI {auc(ci.low)} to {auc(ci.high)}</p>}
      <ul className="mt-3 space-y-1 text-sm text-text-muted">
        {m.test.ece != null && <li>Calibration error (ECE) <span className="font-mono text-text">{m.test.ece.toFixed(3)}</span></li>}
        {singles.length > 1 && singles.map(([k, v]) => <li key={k}>{k} alone <span className="font-mono text-text">{auc(v)}</span></li>)}
        {m.test.combination_gain && (
          <li>
            Gain from combining <span className="font-mono text-text">+{m.test.combination_gain.macro_auc_gain.toFixed(3)}</span>{" "}
            <span className="font-mono text-xs text-text-subtle">(CI {m.test.combination_gain.ci95.map((x) => x.toFixed(3)).join(" to ")})</span>
          </li>
        )}
        {scenarios.map(([k, v]) => (
          <li key={k}>From {SCENARIO_COPY[k] ?? k}: <span className="font-mono text-text">{auc(v.macro_auc)}</span></li>
        ))}
        {m.route?.evidence && (
          <li>
            With 2 mV of added wander: <span className="font-mono text-text">{auc(m.route.evidence.auc_routed)}</span>, where the
            standard model fell to <span className="font-mono text-text">{auc(m.route.evidence.auc_served)}</span>
          </li>
        )}
      </ul>
      <button type="button" className={cn("mt-auto pt-4 text-left text-sm font-medium", selected ? "text-text" : "text-accent hover:underline")} onClick={onSelect} aria-pressed={selected}>
        {selected ? "Shown below" : "Show its 71 statements"}
      </button>
    </article>
  );
}

type SortKey = "name" | "auc" | "positives";

function StatementTable({ m }: { m: ModelInfo }) {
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
        <div>
          <h2 id="stmt-h" className="font-display text-xl font-semibold text-text">{modelLabel(m.name)}: statement by statement</h2>
          <p className="text-sm text-text-muted">
            {m.test.dataset}{n ? `, ${n.toLocaleString()} ECGs` : ""}. Sensitivity, specificity and PPV are at each statement&apos;s own cut-off ({m.threshold_rule ?? "chosen on fold 9"}).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative">
            <span className="sr-only">Find a statement</span>
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-subtle" aria-hidden />
            <input className="field w-56 py-2 pl-9 text-sm" placeholder="Find a statement" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <label className="text-sm text-text-muted">
            <span className="sr-only">Sort by</span>
            <select className="field w-auto py-2 text-sm" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
              <option value="auc">Best recognised first (10+ test examples)</option>
              <option value="positives">Most test examples first</option>
              <option value="name">A to Z</option>
            </select>
          </label>
        </div>
      </div>
      <div className="overflow-x-auto rounded-2xl border border-border bg-surface">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-border bg-surface-2 text-xs text-text-muted">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">Statement</th>
              <th scope="col" className="px-3 py-2.5 font-medium">AUC (95% CI)</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Test examples</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Sensitivity</th>
              <th scope="col" className="px-3 py-2.5 font-medium">Specificity</th>
              <th scope="col" className="px-3 py-2.5 font-medium">PPV</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((s) => {
              const t = s.test;
              const few = (t?.positives ?? 0) < 10;
              return (
                <tr key={s.code}>
                  <td className="px-4 py-2.5">
                    <span className="text-text">{s.name}</span> <span className="font-mono text-[11px] text-text-subtle">{s.code}</span>
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-text">
                    {auc(t?.auc)}{t?.auc_ci95 && <span className="text-xs text-text-subtle"> ({auc(t.auc_ci95[0])}–{auc(t.auc_ci95[1])})</span>}
                  </td>
                  <td className={cn("px-3 py-2.5 font-mono tabular-nums", few ? "text-[var(--call-unsure-ink)]" : "text-text-muted")} title={few ? "Fewer than 10 positive test ECGs: the numbers are very uncertain" : undefined}>
                    {t ? t.positives : "–"}
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-text-muted">{s.threshold == null ? "no cut-off" : pct(t?.sensitivity)}</td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-text-muted">{s.threshold == null ? "" : pct(t?.specificity)}</td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-text-muted">{s.threshold == null ? "" : pct(t?.ppv)}</td>
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-text-muted">No statement matches “{q}”.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-text-subtle">
        AUC: how well the statement is ranked, 1 = perfectly, 0.5 = chance. Statements with fewer than 10 positive test ECGs are marked:
        their numbers could be far off.
      </p>
    </section>
  );
}

export default function Evidence() {
  const t = useT();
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
    <div className="space-y-8">
      <header className="max-w-3xl">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-text sm:text-4xl">Evidence</h1>
        <p className="mt-3 text-text-muted">
          How each model the reader uses scored on ECGs it never trained on. Every number here is read live from the
          served models&apos; own files, so it always matches what reads your ECG.
        </p>
        <p className="mt-3"><Link href="/lab/break-it" className="font-medium text-heart hover:underline">{t("breakit.tryIt")}</Link></p>
      </header>
      {error ? (
        <ErrorState error={error} onRetry={load} />
      ) : !models ? (
        <Working label="Loading the models" />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {models.map((m) => (
              <ModelCard key={m.name} m={m} selected={selected?.name === m.name} onSelect={() => setChosen(m.name)} />
            ))}
          </div>
          {selected && <StatementTable m={selected} />}
          {primary && (
            <section className="rounded-2xl border border-border bg-surface-2 px-5 py-4 text-sm text-text-muted">
              <p className="font-medium text-text">{primary.intended_use}</p>
              {primary.limitations && <ul className="mt-2 list-disc space-y-1 pl-5">{primary.limitations.map((l) => <li key={l}>{l}</li>)}</ul>}
            </section>
          )}
        </>
      )}
    </div>
  );
}
