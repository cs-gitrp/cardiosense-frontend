"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { ApiError, getClinicalCard, getClinicalForm, predictClinical } from "@/lib/cardiosense/client";
import { clinicalPayload, fieldSpec, pct } from "@/lib/cardiosense/reading";
import type { ClinicalCard, ClinicalField, ClinicalForm, ClinicalPrediction } from "@/lib/cardiosense/types";
import { Markdown } from "@/components/system/Markdown";
import { ErrorState, Working } from "@/components/system/States";
import { Segmented } from "@/components/ui/Segmented";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
type T = ReturnType<typeof useT>;

/** A field's label and note in the reader's language, falling back to the server's English. */
function fieldText(t: T, f: ClinicalField) {
  const label = t(`risk.fields.${f.form_field}.label` as Key);
  const note = t(`risk.fields.${f.form_field}.note` as Key);
  const known = !label.startsWith("risk.");
  return { label: known ? label : f.meaning, note: known ? note : f.note };
}

/** An option's words; the value sent to the server stays the server's own label. */
function optionText(t: T, field: string, code: string, fallback: string) {
  const s = t(`risk.options.${field}.${code}` as Key);
  return s.startsWith("risk.") ? cap(fallback) : s;
}

function Field({ f, value, onChange, problem }: {
  f: ClinicalField; value: string; onChange: (v: string) => void; problem?: string;
}) {
  const t = useT();
  const id = useId();
  const labelId = useId();
  const spec = fieldSpec(f);
  const required = f.required === "yes";
  const { label, note } = fieldText(t, f);
  const help = [note, spec.type === "number" && Number.isFinite(spec.min) ? `${spec.min} – ${spec.max} ${spec.unit}` : ""].filter(Boolean).join(" · ");
  const isChoice = spec.type === "choice";
  const LabelTag = isChoice ? "p" : "label";
  return (
    <div>
      <LabelTag id={labelId} {...(isChoice ? {} : { htmlFor: id })} className="mb-1.5 flex items-baseline gap-2 text-sm font-medium text-ink">
        {label}
        {!required && <span className="text-xs font-normal text-ink-3">{t("risk.optional")}</span>}
      </LabelTag>
      {spec.type === "choice" ? (
        <div role="radiogroup" aria-labelledby={labelId} aria-invalid={!!problem}
          className={cn("grid gap-2", spec.options.length > 3 ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2 sm:grid-cols-3")}>
          {spec.options.map((o) => {
            const on = value === o.label;
            return (
              <button key={o.code} type="button" role="radio" aria-checked={on}
                onClick={() => onChange(on && !required ? "" : o.label)}
                className={cn("rounded-[10px] border px-3.5 py-2.5 text-left text-sm transition-colors",
                  on ? "border-heart bg-heart-soft text-ink" : "border-line-strong bg-surface text-ink hover:bg-surface-2")}>
                {optionText(t, f.form_field, o.code, o.label)}
              </button>
            );
          })}
        </div>
      ) : (
        <input id={id} className="field font-mono" inputMode="decimal" value={value} aria-invalid={!!problem}
          placeholder={spec.unit} onChange={(e) => onChange(e.target.value)} />
      )}
      {problem ? <p className="mt-1 text-xs text-danger">{problem}</p> : help && <p className="mt-1 text-xs text-ink-3">{help}</p>}
    </div>
  );
}

function localProblems(t: T, fields: ClinicalField[], values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    const v = (values[f.form_field] ?? "").trim();
    if (!v) {
      if (f.required === "yes") out[f.form_field] = t("risk.needed");
      continue;
    }
    const s = fieldSpec(f);
    if (s.type === "number") {
      const n = Number(v);
      if (!Number.isFinite(n)) out[f.form_field] = t("risk.aNumber");
      else if (n < s.min || n > s.max) out[f.form_field] = t("risk.between", { min: s.min, max: s.max, unit: s.unit });
    }
  }
  return out;
}

/** The factors behind a score, told by the lens. */
function Factors({ r }: { r: ClinicalPrediction }) {
  const t = useT();
  const lens = useLens();
  if (!r.top_factors.length) return null;
  return (
    <>
      <h2 className="mt-5 text-sm font-semibold text-ink">{t("risk.addedUp")}</h2>
      <ul className="mt-2 space-y-2">
        {r.top_factors.map((f) => (
          <li key={f.field + f.label} className="flex items-center gap-3 text-sm">
            <span className={cn("w-10 shrink-0 text-right font-mono tabular-nums", f.effect === "raises risk" ? "text-likely" : "text-ok")}>
              {f.points != null ? `${f.points > 0 ? "+" : ""}${f.points}` : f.log_odds > 0 ? "↑" : "↓"}
            </span>
            <span className="text-ink">{cap(f.label)}</span>
            <span className="ml-auto text-right text-xs text-ink-3">
              {f.value}
              {lens === "clinician" && <span className="block font-mono">{t("risk.logOdds", { v: f.log_odds.toFixed(2) })}</span>}
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

/** "What if": change one answer and the same model scores it again. Paced so it never nears the server's limit. */
function WhatIf({ used, base, baseResult }: { used: ClinicalField[]; base: Record<string, string>; baseResult: ClinicalPrediction }) {
  const t = useT();
  const [vals, setVals] = useState(base);
  const [now, setNow] = useState<ClinicalPrediction | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const changed = used.some((f) => (vals[f.form_field] ?? "") !== (base[f.form_field] ?? ""));

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!changed) { setNow(null); return; }
    timer.current = setTimeout(async () => {
      setBusy(true);
      try { setNow(await predictClinical(clinicalPayload(used, vals))); } catch { setNow(null); } finally { setBusy(false); }
    }, 700);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [vals, changed, used]);

  return (
    <section className="panel p-5 sm:p-6" aria-labelledby="whatif-h">
      <h2 id="whatif-h" className="font-display text-base font-semibold text-ink">{t("risk.whatIf")}</h2>
      <p className="mt-1 text-sm text-ink-2">{t("risk.whatIfHint")}</p>
      <div className="mt-4 space-y-4">
        {used.map((f) => {
          const spec = fieldSpec(f);
          const { label } = fieldText(t, f);
          const v = vals[f.form_field] ?? "";
          if (spec.type === "choice") {
            const opts = spec.options.map((o) => ({ value: o.label, label: optionText(t, f.form_field, o.code, o.label) }));
            return (
              <div key={f.form_field}>
                <p className="mb-1.5 text-sm text-ink-2">{label}</p>
                {opts.length <= 3 ? (
                  <Segmented label={label} value={v} size="sm" options={opts} onChange={(x) => setVals((p) => ({ ...p, [f.form_field]: x }))} />
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {opts.map((o) => (
                      <button key={o.value} type="button" aria-pressed={v === o.value} onClick={() => setVals((p) => ({ ...p, [f.form_field]: o.value }))}
                        className={cn("chip", v === o.value && "border-heart bg-heart-soft text-ink")}>{o.label}</button>
                    ))}
                  </div>
                )}
              </div>
            );
          }
          if (!v) return null;  // only answers the person gave can be moved
          const step = f.form_field === "st_depression" ? 0.1 : 1;
          return (
            <label key={f.form_field} className="block">
              <span className="flex items-baseline justify-between text-sm text-ink-2">
                {label} <span className="font-mono text-ink">{v} {spec.unit}</span>
              </span>
              <input type="range" className="mt-1 w-full accent-[var(--heart)]" min={spec.min} max={spec.max} step={step} value={Number(v)}
                onChange={(e) => setVals((p) => ({ ...p, [f.form_field]: e.target.value }))} />
            </label>
          );
        })}
      </div>
      <div className="mt-5 flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-line pt-4" aria-live="polite">
        <span className="text-sm text-ink-3">{t("risk.was", { p: pct(baseResult.probability) })}</span>
        <span className="font-display text-2xl font-semibold text-ink">{busy ? "…" : t("risk.now", { p: pct((now ?? baseResult).probability) })}</span>
        {changed && (
          <button type="button" className="btn-ghost ml-auto !px-2.5 !py-1.5 text-xs" onClick={() => setVals(base)}>
            <RotateCcw size={13} aria-hidden /> {t("risk.reset")}
          </button>
        )}
      </div>
    </section>
  );
}

export default function ClinicalLab() {
  const t = useT();
  const lens = useLens();
  const [form, setForm] = useState<ClinicalForm | null>(null);
  const [card, setCard] = useState<ClinicalCard | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ r: ClinicalPrediction; at: Record<string, string> } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = useCallback(() => {
    setLoadError(null);
    setForm(null);
    getClinicalForm().then(setForm).catch(setLoadError);
    getClinicalCard().then(setCard).catch(() => setCard(null));
  }, []);
  useEffect(load, [load]);

  const used = form?.fields.filter((f) => f.used_by_model) ?? [];
  const unused = form?.fields.filter((f) => !f.used_by_model) ?? [];

  const score = async () => {
    const p = localProblems(t, used, values);
    setProblems(p);
    if (Object.keys(p).length) return;
    setBusy(true);
    setError(null);
    try {
      setResult({ r: await predictClinical(clinicalPayload(used, values)), at: { ...values } });
    } catch (err) {
      if (err instanceof ApiError && err.kind === "invalid" && err.problems.length) {
        const byField: Record<string, string> = {};
        for (const pr of err.problems) {
          const [k, ...rest] = pr.split(":");
          byField[k.trim()] = cap(rest.join(":").trim()) + ".";
        }
        setProblems(byField);
      } else setError(err);
    } finally {
      setBusy(false);
    }
  };

  const r = result?.r;
  return (
    <div className="space-y-8">
      <header className="max-w-3xl">
        <p className="label-mono">{t("risk.kicker")}</p>
        <h1 className="display-l mt-2 text-ink">{t("risk.title")}</h1>
        <p className="mt-3 text-ink-2">{t("risk.intro")}</p>
        <p className="mt-2 text-sm text-ink-3">{t("risk.forWhom")}</p>
      </header>

      {loadError ? (
        <ErrorState error={loadError} onRetry={load} />
      ) : !form ? (
        <Working label={t("risk.loading")} />
      ) : !form.model_loaded ? (
        <ErrorState error={new ApiError("unavailable", "The clinical model is not loaded on this server.")} onRetry={load} />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <form onSubmit={(e) => { e.preventDefault(); void score(); }} noValidate className="panel space-y-5 p-5 sm:p-6">
            {used.map((f) => (
              <Field key={f.form_field} f={f} value={values[f.form_field] ?? ""} problem={problems[f.form_field]}
                onChange={(v) => { setValues((x) => ({ ...x, [f.form_field]: v })); setResult(null); }} />
            ))}
            {unused.length > 0 && (
              <p className="text-xs text-ink-3">{t("risk.notUsed", { list: unused.map((f) => f.meaning.toLowerCase()).join(", ") })}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn-primary" disabled={busy}>{busy ? t("risk.scoring") : t("risk.score")}</button>
              <button type="button" className="btn-secondary" onClick={() => { setValues({}); setProblems({}); setResult(null); }}>{t("risk.clear")}</button>
            </div>
          </form>

          <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            {error ? <ErrorState error={error} onRetry={() => void score()} /> : null}
            {r ? (
              <>
                <section aria-live="polite" className="panel p-5 sm:p-6">
                  <p className="text-sm text-ink-2">{t("risk.resultLabel")}</p>
                  <p className="mt-1 font-display text-5xl font-semibold tracking-tight text-ink">{pct(r.probability)}</p>
                  <p className="mt-2 text-sm text-ink-2">
                    {lens === "me" ? t("risk.meResult", { n: Math.round(r.probability * 100) }) : t("risk.meaning", { rows: r.model.trained_rows })}
                    {lens !== "me" && card?.threshold != null && <> {t("risk.cutoff", { p: pct(card.threshold) })}</>}
                  </p>
                  {lens === "clinician" && !r.calibrated.applied && <p className="mt-1 text-xs text-ink-3">{t("risk.uncalibrated")}</p>}
                  <Factors r={r} />
                  {r.warnings.length > 0 && (
                    <ul className="mt-5 space-y-2 border-t border-line pt-4 text-xs text-ink-2">{r.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
                  )}
                </section>
                <WhatIf key={JSON.stringify(result.at)} used={used} base={result.at} baseResult={r} />
              </>
            ) : (
              <section className="rounded-[14px] border border-dashed border-line-strong bg-surface-2 p-6 text-sm text-ink-2">{t("risk.empty")}</section>
            )}
          </div>
        </div>
      )}

      {card && (
        <details className="panel group p-5 sm:p-6" open={lens === "clinician"}>
          <summary className="cursor-pointer list-none font-display font-semibold text-ink marker:hidden">
            {t("risk.card")} <span className="font-normal text-ink-3">{t("risk.cardNote")}</span>
          </summary>
          <div className="mt-4"><Markdown source={card.model_card_markdown} skipTitle /></div>
        </details>
      )}
    </div>
  );
}
