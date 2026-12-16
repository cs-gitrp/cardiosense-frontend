"use client";
import { useCallback, useEffect, useId, useState } from "react";
import { ApiError, getClinicalCard, getClinicalForm, predictClinical } from "@/lib/cardiosense/client";
import { clinicalPayload, fieldSpec, pct } from "@/lib/cardiosense/reading";
import type { ClinicalCard, ClinicalField, ClinicalForm, ClinicalPrediction } from "@/lib/cardiosense/types";
import { Markdown } from "@/components/system/Markdown";
import { ErrorState, Working } from "@/components/system/States";
import { cn } from "@/lib/utils";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function Field({ f, value, onChange, problem }: {
  f: ClinicalField; value: string; onChange: (v: string) => void; problem?: string;
}) {
  const id = useId();
  const labelId = useId();
  const spec = fieldSpec(f);
  const asButtons = spec.type === "choice" && spec.options.length <= 3;
  const LabelTag = asButtons ? "p" : "label";
  const required = f.required === "yes";
  const help = [f.note, spec.type === "number" && Number.isFinite(spec.min) ? `${spec.min} to ${spec.max} ${spec.unit}` : ""]
    .filter(Boolean).join(" ");
  return (
    <div>
      <LabelTag id={labelId} {...(asButtons ? {} : { htmlFor: id })} className="mb-1.5 flex items-baseline gap-2 text-sm font-medium text-text">
        {f.meaning}
        {!required && <span className="text-xs font-normal text-text-subtle">optional</span>}
      </LabelTag>
      {spec.type === "choice" ? (
        asButtons ? (
          <div role="radiogroup" aria-labelledby={labelId} aria-invalid={!!problem} className="flex flex-wrap gap-2">
            {spec.options.map((o) => (
              <button
                key={o.code}
                type="button"
                role="radio"
                aria-checked={value === o.label}
                onClick={() => onChange(value === o.label && !required ? "" : o.label)}
                className={cn(
                  "rounded-xl border px-3.5 py-2 text-sm transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent",
                  value === o.label ? "border-text bg-text text-white" : "border-border-dark bg-white text-text hover:bg-surface-2",
                )}
              >
                {cap(o.label)}
              </button>
            ))}
          </div>
        ) : (
          <select id={id} className="field" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!problem}>
            <option value="">{required ? "Choose…" : "Not known"}</option>
            {spec.options.map((o) => <option key={o.code} value={o.label}>{cap(o.label)}</option>)}
          </select>
        )
      ) : (
        <input
          id={id}
          className="field font-mono"
          inputMode="decimal"
          value={value}
          aria-invalid={!!problem}
          placeholder={spec.unit}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
      {problem ? <p className="mt-1 text-xs text-rose-700">{problem}</p> : help && <p className="mt-1 text-xs text-text-subtle">{help}</p>}
    </div>
  );
}

function localProblems(fields: ClinicalField[], values: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    const v = (values[f.form_field] ?? "").trim();
    if (!v) {
      if (f.required === "yes") out[f.form_field] = "Needed for the score.";
      continue;
    }
    const s = fieldSpec(f);
    if (s.type === "number") {
      const n = Number(v);
      if (!Number.isFinite(n)) out[f.form_field] = "A number, please.";
      else if (n < s.min || n > s.max) out[f.form_field] = `Between ${s.min} and ${s.max} ${s.unit}.`;
    }
  }
  return out;
}

export default function ClinicalLab() {
  const [form, setForm] = useState<ClinicalForm | null>(null);
  const [card, setCard] = useState<ClinicalCard | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [result, setResult] = useState<ClinicalPrediction | null>(null);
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
    const p = localProblems(used, values);
    setProblems(p);
    if (Object.keys(p).length) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await predictClinical(clinicalPayload(used, values)));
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
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void score();
  };

  return (
    <div className="space-y-8">
      <header className="max-w-3xl">
        <p className="text-sm font-medium text-accent">Clinical Risk Lab</p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-text sm:text-4xl">
          A risk score you can check by hand
        </h1>
        <p className="mt-3 text-text-muted">
          Six answers, a few points each, and the chance of coronary artery disease among 918 patients referred for
          angiography at four hospitals in the 1980s. A teaching tool that shows how a classical score is built and how
          it holds up at a hospital it never saw. It is separate from the ECG reader.
        </p>
      </header>

      {loadError ? (
        <ErrorState error={loadError} onRetry={load} />
      ) : !form ? (
        <Working label="Loading the form" />
      ) : !form.model_loaded ? (
        <ErrorState error={new ApiError("unavailable", "The clinical model is not loaded on this server.")} onRetry={load} />
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <form onSubmit={submit} noValidate className="space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-6">
            {used.map((f) => (
              <Field
                key={f.form_field}
                f={f}
                value={values[f.form_field] ?? ""}
                problem={problems[f.form_field]}
                onChange={(v) => { setValues((x) => ({ ...x, [f.form_field]: v })); setResult(null); }}
              />
            ))}
            {unused.length > 0 && (
              <p className="text-xs text-text-subtle">
                Not used by this score (too often unrecorded, or not better on a new hospital):{" "}
                {unused.map((f) => f.meaning.toLowerCase()).join(", ")}.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn-primary" disabled={busy}>{busy ? "Scoring…" : "Score"}</button>
              <button type="button" className="btn-secondary" onClick={() => { setValues({}); setProblems({}); setResult(null); }}>
                Clear
              </button>
            </div>
          </form>

          <div className="space-y-4 lg:sticky lg:top-24 lg:self-start">
            {error ? <ErrorState error={error} onRetry={() => void score()} /> : null}
            {result ? (
              <section aria-live="polite" className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
                <p className="text-sm text-text-muted">Estimated chance of coronary artery disease</p>
                <p className="mt-1 font-display text-5xl font-semibold tracking-tight text-text">{pct(result.probability)}</p>
                <p className="mt-2 text-sm text-text-muted">
                  More than 50% narrowing in a major vessel on angiography, for someone like this among the {result.model.trained_rows} referred patients
                  the score learned from.{card?.threshold != null && <> The score&apos;s cut-off is {pct(card.threshold)}.</>}
                </p>
                {result.top_factors.length > 0 && (
                  <>
                    <h2 className="mt-5 text-sm font-semibold text-text">What added up</h2>
                    <ul className="mt-2 space-y-2">
                      {result.top_factors.map((f) => (
                        <li key={f.field + f.label} className="flex items-center gap-3 text-sm">
                          <span className={cn("w-10 shrink-0 text-right font-mono tabular-nums", f.effect === "raises risk" ? "text-[var(--call-likely)]" : "text-emerald-700")}>
                            {f.points != null ? `${f.points > 0 ? "+" : ""}${f.points}` : f.log_odds > 0 ? "↑" : "↓"}
                          </span>
                          <span className="text-text">{cap(f.label)}</span>
                          <span className="ml-auto text-xs text-text-subtle">{f.value}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {result.warnings.length > 0 && (
                  <ul className="mt-5 space-y-2 border-t border-border pt-4 text-xs text-text-muted">
                    {result.warnings.map((w, i) => <li key={i}>{w}</li>)}
                  </ul>
                )}
              </section>
            ) : (
              <section className="rounded-2xl border border-dashed border-border-dark bg-surface-2/50 p-6 text-sm text-text-muted">
                Fill in the six answers and press Score. The result shows each point that went into it.
              </section>
            )}
          </div>
        </div>
      )}

      {card && (
        <details className="group rounded-2xl border border-border bg-surface p-5 sm:p-6">
          <summary className="cursor-pointer list-none font-display font-semibold text-text marker:hidden">
            How it was built and tested <span className="font-normal text-text-subtle">(model card)</span>
          </summary>
          <div className="mt-4"><Markdown source={card.model_card_markdown} skipTitle /></div>
        </details>
      )}
    </div>
  );
}
