"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { ApiError, getClinicalCard, getClinicalForm, predictClinical } from "@/lib/cardiosense/client";
import { clinicalPayload, fieldSpec, pct } from "@/lib/cardiosense/reading";
import type { ClinicalCard, ClinicalField, ClinicalForm, ClinicalPrediction } from "@/lib/cardiosense/types";
import { Markdown } from "@/components/system/Markdown";
import "./risk.css";
import { ErrorState, Working } from "@/components/system/States";
import { Segmented } from "@/components/ui/Segmented";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLang, useLens } from "@/lib/prefs/useLens";
import { said, webSource } from "@/lib/cardiosense/safety";
import Link from "next/link";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** For the middle of a sentence: "Resting ECG" becomes "resting ECG", and a word in capitals (ST, ECG) stays as it is. */
const uncap = (s: string) => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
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
  const help = [note, spec.type === "number" && Number.isFinite(spec.min) ? t("risk.range", { min: String(spec.min).replace("-", "−"), max: spec.max, unit: spec.unit }) : ""].filter(Boolean).join(" ");
  const isChoice = spec.type === "choice";
  const LabelTag = isChoice ? "p" : "label";
  return (
    <div className="rk-field">
      <LabelTag id={labelId} {...(isChoice ? {} : { htmlFor: id })} className="rk-q">
        {label}
        {!required && <span>{t("risk.optional")}</span>}
      </LabelTag>
      {spec.type === "choice" ? (
        <div role="radiogroup" aria-labelledby={labelId} aria-invalid={!!problem}
          className="rk-choices">
          {spec.options.map((o) => {
            const on = value === o.label;
            return (
              <button key={o.code} type="button" role="radio" aria-checked={on}
                onClick={() => onChange(on && !required ? "" : o.label)}
                className="rk-choice">
                {optionText(t, f.form_field, o.code, o.label)}
              </button>
            );
          })}
        </div>
      ) : (
        <span className="rk-number"><input id={id} inputMode="decimal" value={value} aria-invalid={!!problem} size={5}
          onChange={(e) => onChange(e.target.value)} /><span aria-hidden>{spec.unit}</span></span>
      )}
      {problem ? <p className="rk-bad" role="alert">{problem}</p> : help && <p className="rk-help">{help}</p>}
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

/** The score as arithmetic: every point is a block, stacked on the one before it, so the total can be counted by eye.
 *  Points that lower the chance hang below the line. */
function Factors({ r }: { r: ClinicalPrediction }) {
  const t = useT();
  const lens = useLens();
  if (!r.top_factors.length) return null;
  const pts = r.top_factors.every((f) => f.points != null);
  const total = r.top_factors.reduce((a, f) => a + (f.points ?? 0), 0);
  return (
    <section className="rk-sum" aria-labelledby="rk-sum-h">
      <h2 id="rk-sum-h" className="display-m">{t("risk.addedUp")}</h2>
      <ol>
        {r.top_factors.map((f, i) => (
          <li key={f.field + f.label} data-down={f.log_odds < 0 ? "" : undefined} style={{ ["--i" as string]: i }}>
            <span className="rk-pt">{f.points != null ? `${f.points > 0 ? "+" : ""}${f.points}` : f.log_odds > 0 ? "↑" : "↓"}</span>
            <span className="rk-blocks" aria-hidden>{Array.from({ length: Math.abs(f.points ?? 0) }, (_, k) => <i key={k} />)}</span>
            <span className="rk-why">
              {cap(f.label)}
              <small>{f.value}{lens === "clinician" && <span className="font-mono"> {t("risk.logOdds", { v: f.log_odds.toFixed(2) })}</span>}</small>
            </span>
          </li>
        ))}
      </ol>
      {pts && <p className="rk-total"><b>{total}</b> points</p>}
    </section>
  );
}

/** What anyone who reports chest pain is told, above any number: a fixed rule, never the score. */
function ChestPain({ care }: { care: NonNullable<ClinicalPrediction["care"]> }) {
  const lang = useLang();
  const src = (care.sources ?? []).map(webSource).filter((s) => s !== null);
  return (
    <div className="rk-care" data-testid="care">
      <p>{said(care, lang).split(/(112)/).map((x, i) => (x === "112" ? <a key={i} href="tel:112">112</a> : x))}</p>
      {src.length > 0 && <p className="rk-src">{src.map((s, i) => <span key={s.url}>{i > 0 && ", "}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a></span>)}</p>}
    </div>
  );
}

/** The score only knows people a doctor had already sent for an angiogram, so for anyone else there is no number: who it
 *  does know, drawn as a hundred of them, and what to do instead. */
function NotForYou({ reason, share, care }: { reason: string; /** how many in a hundred of the people it learned from had disease */ share: number | null; care: NonNullable<ClinicalPrediction["care"]> }) {
  const t = useT();
  return (
    <section className="rk-not" aria-live="polite" data-testid="not-for-you">
      <h2 className="display-m">{t("risk.not.title")}</h2>
      <p className="rk-means">{reason}</p>
      {share !== null && (
        <figure className="rk-knows">
          <Hundred p={share / 100} />
          <figcaption>{t("risk.not.knows", { n: share })}</figcaption>
        </figure>
      )}
      <ChestPain care={care} />
      <p className="rk-instead">{t("risk.not.instead")}</p>
      <p className="rk-ways"><Link className="btn-primary" href="/read">{t("risk.not.read")}</Link><Link className="btn-secondary" href="/learn">{t("risk.not.learn")}</Link></p>
    </section>
  );
}

/** The chance as a hundred people. */
function Hundred({ p }: { p: number }) {
  const n = Math.round(p * 100);
  return <div className="rk-hundred" aria-hidden>{Array.from({ length: 100 }, (_, i) => <i key={i} data-on={i < n ? "" : undefined} style={{ transitionDelay: `${i * 7}ms` }} />)}</div>;
}

/** "What if": change one answer and the same model scores it again. Paced so it never nears the server's limit. */
function WhatIf({ used, base, baseResult }: { used: ClinicalField[]; base: Record<string, string>; baseResult: ClinicalPrediction & { probability: number } }) {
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
    <section className="rk-if" aria-labelledby="whatif-h">
      <h2 id="whatif-h" className="display-m">{t("risk.whatIf")}</h2>
      <p>{t("risk.whatIfHint")}</p>
      <div className="rk-if-in">
        {used.filter((f) => f.form_field !== "referred").map((f) => {
          const spec = fieldSpec(f);
          const { label } = fieldText(t, f);
          const v = vals[f.form_field] ?? "";
          if (spec.type === "choice") {
            const opts = spec.options.map((o) => ({ value: o.label, label: optionText(t, f.form_field, o.code, o.label) }));
            return (
              <div key={f.form_field}>
                <p className="rk-if-q">{label}</p>
                {opts.length <= 3 ? (
                  <Segmented label={label} value={v} size="sm" options={opts} onChange={(x) => setVals((p) => ({ ...p, [f.form_field]: x }))} />
                ) : (
                  <div className="rk-choices">
                    {opts.map((o) => (
                      <button key={o.value} type="button" aria-pressed={v === o.value} onClick={() => setVals((p) => ({ ...p, [f.form_field]: o.value }))}
                        className="rk-choice">{o.label}</button>
                    ))}
                  </div>
                )}
              </div>
            );
          }
          if (!v) return null;  // only answers the person gave can be moved
          const step = f.form_field === "st_depression" ? 0.1 : 1;
          return (
            <label key={f.form_field} className="rk-slide">
              <span className="rk-if-q">
                {label} <em>{v} {spec.unit}</em>
              </span>
              <input type="range" className="slider" style={{ ["--at" as string]: `${((Number(v) - spec.min) / (spec.max - spec.min)) * 100}%` }} min={spec.min} max={spec.max} step={step} value={Number(v)}
                onChange={(e) => setVals((p) => ({ ...p, [f.form_field]: e.target.value }))} />
            </label>
          );
        })}
      </div>
      <div className="rk-now" aria-live="polite">
        <span>{t("risk.was", { p: pct(baseResult.probability) })}</span>
        <b>{busy ? "…" : t("risk.now", { p: pct((now ?? baseResult).probability) })}</b>
        {changed && (
          <button type="button" className="btn-secondary" onClick={() => setVals(base)}>
            <RotateCcw size={13} aria-hidden /> {t("risk.reset")}
          </button>
        )}
      </div>
    </section>
  );
}

const PAIN_SOURCES = [
  { name: "NHS: angina", url: "https://www.nhs.uk/conditions/angina/" },
  { name: "NHS: heart attack", url: "https://www.nhs.uk/conditions/heart-attack/" },
];

export default function ClinicalLab() {
  const t = useT(), lang = useLang();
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

  const r = result?.r, scored = r && r.probability !== null ? (r as ClinicalPrediction & { probability: number }) : null;
  // asked first: the score can't speak about someone who wasn't sent for an angiogram, so the rest isn't asked of them
  const notSent = used.some((f) => f.form_field === "referred") && values.referred === "no";
  // "| **All** | 918 | 55% | 79% |" in the model card: how many of the people it learned from had disease
  const share = Number(card?.model_card_markdown.match(/\*\*All\*\*\s*\|\s*\d+\s*\|\s*(\d+)%/)?.[1] ?? NaN);
  const pain = { code: "chest_pain", en: t("risk.not.pain"), call: "112", sources: PAIN_SOURCES };
  return (
    <div className="rk">
      <header className="rk-head">
        <div>
          <p className="kick">{t("risk.kicker")}</p>
          <h1 className="display-xl">{t("risk.title")}</h1>
        </div>
        <div>
          <p className="lede">{t("risk.intro")}</p>
          <p className="rk-for">{t("risk.forWhom")}</p>
        </div>
      </header>

      {loadError ? (
        <ErrorState error={loadError} onRetry={load} />
      ) : !form ? (
        <Working label={t("risk.loading")} />
      ) : !form.model_loaded ? (
        <ErrorState error={new ApiError("unavailable", "The clinical model is not loaded on this server.")} onRetry={load} />
      ) : (
        <div className="rk-desk">
          <form onSubmit={(e) => { e.preventDefault(); void score(); }} noValidate className="rk-form">
            {(notSent ? used.filter((f) => f.form_field === "referred") : used).map((f) => (
              <Field key={f.form_field} f={f} value={values[f.form_field] ?? ""} problem={problems[f.form_field]}
                onChange={(v) => { setValues((x) => ({ ...x, [f.form_field]: v })); setResult(null); }} />
            ))}
            {!notSent && unused.length > 0 && (
              <p className="rk-help">{t("risk.notUsed", { list: unused.map((f) => uncap(f.meaning)).join(", ") })}</p>
            )}
            {!notSent && <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn-primary" disabled={busy}>{busy ? t("risk.scoring") : t("risk.score")}</button>
              <button type="button" className="btn-secondary" onClick={() => { setValues({}); setProblems({}); setResult(null); }}>{t("risk.clear")}</button>
            </div>}
          </form>

          <div className="rk-out">
            {error ? <ErrorState error={error} onRetry={() => void score()} /> : null}
            {notSent ? <NotForYou reason={t("risk.not.why")} share={Number.isFinite(share) ? share : null} care={pain} />
            : r && !scored ? <NotForYou reason={r.applies?.reason ? said(r.applies.reason, lang) : t("risk.not.why")} share={Number.isFinite(share) ? share : null} care={r.care ?? pain} />
            : r && scored ? (
              <>
                {r.care && <ChestPain care={r.care} />}
                <section aria-live="polite" className="rk-result">
                  <p className="rk-label">{t("risk.resultLabel")}</p>
                  <div className="rk-chance"><p>{pct(scored.probability)}</p><Hundred p={scored.probability} /></div>
                  <p className="rk-means">
                    {lens === "me" ? t("risk.meResult", { n: Math.round(scored.probability * 100) }) : t("risk.meaning", { rows: r.model.trained_rows })}
                    {lens !== "me" && card?.threshold != null && <> {t("risk.cutoff", { p: pct(card.threshold) })}</>}
                  </p>
                  {lens === "clinician" && r.calibrated && !r.calibrated.applied && <p className="rk-help">{t("risk.uncalibrated")}</p>}
                  <Factors r={r} />
                  {r.warnings.length > 0 && (
                    <ul className="rk-warn">{r.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
                  )}
                </section>
                <WhatIf key={JSON.stringify(result.at)} used={used} base={result.at} baseResult={scored} />
              </>
            ) : (
              <section className="rk-empty"><Hundred p={0} /><p>{t("risk.empty")}</p></section>
            )}
          </div>
        </div>
      )}

      {card && (
        <details className="rk-card" open={lens === "clinician"}>
          <summary>
            <span className="display-m">{t("risk.card")}</span> <span>{t("risk.cardNote")}</span>
          </summary>
          <div className="mt-4"><Markdown source={card.model_card_markdown} skipTitle /></div>
        </details>
      )}
    </div>
  );
}
