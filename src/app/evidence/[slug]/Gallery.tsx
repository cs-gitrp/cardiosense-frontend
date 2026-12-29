"use client";
/** /evidence/<slug>: the failure gallery for one finding (GET /v1/failures/{code}): confident misses, false alarms
 * and can't-tell positives, chosen by the backend's pre-registered rule; the first cases of each list carry the real
 * fold-10 trace (public/failures, scripts/make-failure-traces.mjs). */
import "../evidence.css";
import "@/components/hood/rooms.css";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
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
import { facts } from "@/components/ui/facts";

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
    <div className="hr">
      <header className="gl-open">
        <Link href="/evidence#gallery" className="sky-back">{t("hood.gal.back")}</Link>
        <h1 className="display-l">{t("hood.gal.title", { name })}</h1>
        {data && <Lead d={data} />}
        <p className="hr-note">{t("hood.gal.rule")}</p>
        {findingFor(code) && <p><Link href={learnHref(code)} className="pen-link">{t("hood.gal.atlas", { name })}</Link></p>}
      </header>
      {error ? <ErrorState error={error} onRetry={load} /> : !data ? <Working label={t("hood.gal.loading")} /> : <><WorstOne d={data} name={name} /><Body d={data} /></>}
    </div>
  );
}

/** A finding's name inside a sentence; names that start with an abbreviation keep it. */
const lower = (n: string) => (/^[A-Z][a-z]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n);

/** The mistake itself, large: ten seconds of the first missed (or wrongly called) ECG that has a stored trace. */
function WorstOne({ d, name }: { d: FailureEntry; name: string }) {
  const pick = useMemo(() => {
    for (const k of ["missed", "false_alarms", "cant_tell_positives"] as const) { const c = d.cases[k]?.find((x) => hasTrace(d.code, k, x.ecg_id)); if (c) return { k, c }; }
    return null;
  }, [d]);
  const [path, setPath] = useState("");
  useEffect(() => {
    if (!pick) return;
    let on = true;
    fetch(tracePath(d.code, pick.c.ecg_id)).then((r) => (r.ok ? r.json() : null)).then((doc: { ecg?: EcgData } | null) => {
      const e = doc?.ecg, col = e ? e.leads.indexOf("II") : -1;
      if (!on || !e || col < 0) return;
      const v = e.signal.map((row) => Number((row as (number | null)[])[col] ?? 0)), mid = [...v].sort((a, b) => a - b)[v.length >> 1];
      // 25 mm a second and 10 mm a millivolt, like the paper
      setPath(v.map((y, i) => `${i ? "L" : "M"}${((i / e.fs) * 25).toFixed(2)} ${(16 - (y - mid) * 10).toFixed(2)}`).join(""));
    }).catch(() => {});
    return () => { on = false; };
  }, [d.code, pick]);
  if (!pick || !path) return null;
  const { k } = pick;
  return (
    <figure className="gl-worst bleed">
      <svg viewBox="0 0 250 30" preserveAspectRatio="xMinYMid slice" role="img" aria-label={`Lead II of test ECG ${pick.c.ecg_id}`}><path d={path} pathLength={1} /></svg>
      <figcaption><b>{k === "missed" ? `Cardiologists labelled this ${lower(name)}. The reader said unlikely.` : k === "false_alarms" ? `Cardiologists did not label this ${lower(name)}. The reader said likely.` : `Cardiologists labelled this ${lower(name)}. The reader couldn’t tell.`}</b><small>ECG {pick.c.ecg_id}, lead II</small></figcaption>
    </figure>
  );
}

function Lead({ d }: { d: FailureEntry }) {
  const t = useT();
  const lens = useLens();
  return (
    <p className="lede">
      {t(`hood.gal.lead.${lens}`, { dataset: d.dataset, calls: d.calls, show: d.show, pre: REASONS.map((r) => t(`hood.gal.reasons.${r}`)).join(", ") })}
    </p>
  );
}

function Body({ d }: { d: FailureEntry }) {
  const t = useT();
  if (d.no_test_positives && !d.counts.false_alarms) return <p className="cal">{t("hood.gal.noPositives")}</p>;
  if (!d.has_calls) return <p className="cal">{t("hood.gal.noCalls")}</p>;
  return <Lists d={d} />;
}

/** Who to show: the cases listed here (up to `show` of each kind), never the counts, which are always for everyone. */
export type Who = { sex: "all" | "female" | "male"; age: "all" | "u40" | "40" | "60" | "80" };
const AGES: [Who["age"], string, number, number][] = [["all", "Any age", 0, 999], ["u40", "Under 40", 0, 39], ["40", "40 to 59", 40, 59], ["60", "60 to 79", 60, 79], ["80", "80 and over", 80, 999]];
const SEXES: [Who["sex"], string][] = [["all", "Everyone"], ["female", "Women"], ["male", "Men"]];
export function matches(c: FailureCase, f: Who): boolean {
  if (f.sex !== "all" && (c.sex ?? "").toLowerCase() !== f.sex) return false;
  if (f.age === "all") return true;
  const [, , lo, hi] = AGES.find(([k]) => k === f.age)!;
  return c.age != null && c.age >= lo && c.age <= hi;
}

function Filters({ f, setF, d }: { f: Who; setF: (f: Who) => void; d: FailureEntry }) {
  const shown = FAILURE_KINDS.reduce((n, k) => n + (d.cases[k]?.length ?? 0), 0);
  const kept = FAILURE_KINDS.reduce((n, k) => n + (d.cases[k]?.filter((c) => matches(c, f)).length ?? 0), 0);
  if (!shown) return null;
  return (
    <div className="gl-filters" role="group" aria-label="Show cases by sex and age">
      <div className="gl-seg" role="radiogroup" aria-label="Sex">
        {SEXES.map(([k, name]) => <button key={k} type="button" role="radio" aria-checked={f.sex === k} onClick={() => setF({ ...f, sex: k })}>{name}</button>)}
      </div>
      <div className="gl-seg" role="radiogroup" aria-label="Age">
        {AGES.map(([k, name]) => <button key={k} type="button" role="radio" aria-checked={f.age === k} onClick={() => setF({ ...f, age: k })}>{name}</button>)}
      </div>
      <p className="hr-note" aria-live="polite">
        {f.sex === "all" && f.age === "all" ? `Narrows the ${shown} cases shown below; the counts are always for everyone.` : `${kept} of the ${shown} cases shown below match. The counts are still for everyone.`}
      </p>
    </div>
  );
}

function Lists({ d }: { d: FailureEntry }) {
  const t = useT();
  const lens = useLens();
  const [f, setF] = useState<Who>({ sex: "all", age: "all" });
  return (
    <>
      <section className="gl-sum">
        <div className="ev-share" aria-hidden>
          {([["caught", (d.positives_answered ?? d.positives) - d.counts.missed - d.counts.cant_tell_positives], ["cant", d.counts.cant_tell_positives], ["missed", d.counts.missed]] as const).map(([k, v]) => v > 0 && <i key={k} data-k={k} style={{ flexGrow: v }} />)}
        </div>
        <p data-testid="gal-stats">
          {t("hood.gal.stats", {
            pos: int(d.positives), m: int(d.counts.missed), c: int(d.counts.cant_tell_positives), f: int(d.counts.false_alarms),
            neg: int(d.negatives_answered ?? d.n - d.positives),
          })}
        </p>
      </section>
      <Filters f={f} setF={setF} d={d} />
      {FAILURE_KINDS.map((k) => <KindList key={k} d={d} kind={k} f={f} />)}
      {lens !== "me" && <ReasonCounts d={d} />}
    </>
  );
}

function KindList({ d, kind, f }: { d: FailureEntry; kind: FailureKind; f: Who }) {
  const t = useT();
  const all = d.cases[kind] ?? [];
  const cases = all.filter((c) => matches(c, f));
  const total = d.counts[kind];
  return (
    <section aria-labelledby={`h-${kind}`} id={`k-${kind}`}>
      <div className="gl-kind">
        <span className="figure" aria-hidden>{int(total)}</span>
        <div><h2 id={`h-${kind}`} className="display-m">{t(`hood.gal.kind.${kind}.title`)}</h2><p className="hr-text">{t(`hood.gal.kind.${kind}.about`)}</p></div>
      </div>
      {all.length > 0 && cases.length === 0 ? <p className="hr-note">None of the {all.length} shown here match the filter above.</p> : cases.length === 0 ? <p className="hr-note">{t("hood.gal.empty")}</p> : (
        <>
          <ul className="gl-cases">{cases.map((c) => <CaseCard key={c.ecg_id} code={d.code} kind={kind} c={c} rare={d.rare_below_train_positives} />)}</ul>
          {cases.some((c) => !hasTrace(d.code, kind, c.ecg_id)) && <p className="hr-note">{t("hood.gal.noTrace")}</p>}
          {total > all.length && <p className="hr-note">{t("hood.gal.shown", { shown: all.length, total: int(total) })}</p>}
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
    <li className="slip gl-case" data-open={open || undefined}>
      <div className="gl-top">
        <p className="title-item">{t("hood.gal.who", { sex, age: c.age == null ? "–" : t("hood.gal.years", { age: c.age }) })}</p>
        <span>{t("hood.gal.record", { id: c.ecg_id })}</span>
      </div>
      <p className="gl-why"><span className="sr-only">{t("hood.gal.reason")}: </span>
        <span title={t(`hood.gal.reasonHelp.${c.reason}`, { n: rare })}>{t(`hood.gal.reasons.${c.reason}`)}</span>
        {lens !== "me" && c.reasons.length > 1 && <> (+ {c.reasons.slice(1).map((r) => t(`hood.gal.reasons.${r}`)).join(", ")})</>}
      </p>
      {lens !== "me" && <p className="gl-help">{t(`hood.gal.reasonHelp.${c.reason}`, { n: rare })}</p>}
      <dl>
        <div><dt>{t(`hood.gal.call.${call}`)}</dt><dd className="n">{t("hood.gal.p", { p: f3(c.p), c: f3(c.cutoff) })}</dd></div>
        <div><dt>{t("hood.gal.labels")}</dt><dd>
          {labels.map(([l, lik], i) => (
            <span key={l}>
              {i ? ", " : ""}
              {findingFor(l) ? <Link href={learnHref(l)} className={cn("ev-go", l === code && "font-semibold")}>{nameFor(l)}</Link> : nameFor(l)}
              {lens === "clinician" && lik > 0 && <small> {t("hood.gal.likelihood", { l: lik })}</small>}
            </span>
          ))}
        </dd></div>
      </dl>
      {lens !== "me" && <p className="gl-help">{t("hood.gal.quality", { v: c.quality.verdict ?? "–" })}{c.routed_mV != null && <> · {t("hood.gal.routed", { mv: f2(c.routed_mV) })}</>}</p>}
      {traced ? (
        <div className="gl-trace">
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
            <p role="status" className="hr-note">{t("hood.gal.traceLoading")}</p>
          ))}
        </div>
      ) : null}
    </li>
  );
}

function ReasonCounts({ d }: { d: FailureEntry }) {
  const t = useT();
  return (
    <section aria-labelledby="rc-h">
      <h2 id="rc-h" className="display-m">{t("hood.gal.reasonCounts")}</h2>
      <div ref={facts} data-stack className="tbl hr-gap" tabIndex={0} role="region" aria-label={t("hood.gal.reasonCounts")}>
        <table style={{ minWidth: 560 }}>
          <thead><tr><th scope="col">{t("hood.gal.reason")}</th>{FAILURE_KINDS.map((k) => <th key={k} scope="col">{t(`hood.gal.kind.${k}.title`)}</th>)}</tr></thead>
          <tbody>
            {REASONS.map((r) => <tr key={r}><th scope="row">{t(`hood.gal.reasons.${r}`)}</th>{FAILURE_KINDS.map((k) => <td key={k} className="n">{d.reason_counts[k]?.[r] ?? 0}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
    </section>
  );
}
