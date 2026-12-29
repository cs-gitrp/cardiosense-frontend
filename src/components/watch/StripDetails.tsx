"use client";
import { ExternalLink, MoveRight } from "lucide-react";
import { useT } from "@/lib/i18n/useT";
import type { Key } from "@/lib/i18n";
import { useLens } from "@/lib/prefs/useLens";
import type { Calm } from "@/lib/watch/calm";
import { aboutExtraBeats, methodWords, reasonWords, sourceLink, whyOf } from "@/lib/watch/reason";
import { oneIn, stripTime } from "@/lib/watch/strip";
import type { StripMeta, WatchRule, WatchStrip } from "@/lib/watch/types";
import { Trace } from "./WatchTrace";
import { useEarlyText, useRateText, useSaid } from "./parts";
import { facts } from "@/components/ui/facts";

const pct = (x: number) => (x * 100).toFixed(1);

/** The 30 s strip with each beat marked, its legend, and (Learner) how to spot early beats. */
export function StripTrace({ strip }: { strip: WatchStrip }) {
  const t = useT();
  const lens = useLens();
  const d = strip.display;
  const noisy = (strip.noise?.segments ?? []).filter((g) => g.issues.some((i) => i !== "baseline wander"));
  const c = strip.beats.counts;
  return (
    <section className="wt-trace" aria-labelledby="ws-trace">
      <div>
        <h2 id="ws-trace" className="title-sub">{t("watch.trace.title", { s: Math.round(strip.seconds) })}</h2>
        <p className="text-sm text-ink-2">{t("watch.trace.hint")}</p>
      </div>
      {d?.signal?.length ? (
        <Trace values={d.signal} fs={d.fs} beats={strip.beats.list} noise={noisy} className="wt-paper"
          label={t("watch.trace.aria", { s: Math.round(strip.seconds), n: strip.beats.list.length, S: c.S ?? 0, V: c.V ?? 0 })}
          rowLabel={(a, b) => t("watch.trace.row", { a, b })} />
      ) : <p className="text-sm text-ink-2">{t("watch.trace.none")}</p>}
      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-ink-2" data-testid="trace-legend">
        <li className="inline-flex items-center gap-1.5"><span className="h-3 w-px bg-ink-3" aria-hidden />{t("watch.trace.legendN")}</li>
        <li className="inline-flex items-center gap-1.5"><Mark>S</Mark>{t("watch.trace.legendS")}</li>
        <li className="inline-flex items-center gap-1.5"><Mark>V</Mark>{t("watch.trace.legendV")}</li>
        {noisy.length > 0 && <li className="inline-flex items-center gap-1.5"><span className="h-3 w-4 rounded-sm bg-ink-3 opacity-30" aria-hidden />{t("watch.trace.legendNoise")}</li>}
      </ul>
      {lens === "learner" && (
        <div className="wt-how" data-testid="learner-howto">
          <h3 className="title-item">{t("watch.learner.title")}</h3>
          <ul className="mt-2 space-y-1.5 text-ink-2">
            <li>{t("watch.learner.pvc")}</li>
            <li>{t("watch.learner.pac")}</li>
            <li className="text-ink-3">{t("watch.learner.tip")}</li>
          </ul>
        </div>
      )}
    </section>
  );
}

function Mark({ children }: { children: string }) {
  return (
    <span aria-hidden className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[color:var(--unsure-mark)] bg-unsure-soft font-mono text-xs font-bold text-ink">{children}</span>
  );
}

/** One rule's reason in the reader's language, or the API's own English when this page doesn't know the rule. */
export function useReasonText() {
  const t = useT();
  return (s: WatchStrip, r: WatchRule) => {
    const w = reasonWords(s, r);
    return (w ? t(`watch.why.reasons.${w.key}` as Key, w.slots) : r.finding).replace(/(\d) (s|bpm|mV)\b/g, "$1\u00a0$2");   // a number keeps its unit
  };
}

function Firm({ r }: { r: WatchRule }) {
  const t = useT();
  return <span className="chip">{r.strength === "explains" ? t("watch.why.firmExplains") : t("watch.why.firmMay")}</span>;
}

function Source({ r }: { r: WatchRule }) {
  const t = useT();
  if (!r.source && !r.source_kind) return null;
  const href = sourceLink(r.source);
  return (
    <span className="text-xs text-ink-3">
      {aboutExtraBeats(r) ? t("watch.why.sourceOther") : t("watch.why.source", { kind: r.source_kind ?? r.source ?? "" })}
      {href && <> · <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-ink">{t("watch.why.sourceOpen")} <ExternalLink size={11} aria-hidden /></a></>}
    </span>
  );
}

/** "Why your watch said …": the main reason in plain words, how firm it is, its source, and what else was seen. */
export function WhyPanel({ strip }: { strip: WatchStrip }) {
  const t = useT();
  const lens = useLens();
  const reason = useReasonText();
  const ex = strip.explanation;
  const label = strip.watch.label;
  const { main, rest } = whyOf(strip);
  if (!ex?.applies) {
    return (
      <section className="wt-sec" aria-labelledby="ws-why" data-testid="why">
        <h2 id="ws-why" className="title-sub">{label ? t("watch.why.classifiedTitle", { label }) : t("watch.why.titleNone")}</h2>
        <p className="text-ink-2">{t("watch.why.classified")}{strip.beats.early_beats > 0 ? ` ${t("watch.why.classifiedEarly", { n: strip.beats.early_beats })}` : ""}</p>
      </section>
    );
  }
  return (
    <section className="wt-sec wt-why" aria-labelledby="ws-why" data-testid="why">
      <h2 id="ws-why" className="display-m">{label ? t("watch.why.title", { label }) : t("watch.why.titleNone")}</h2>
      {main ? (
        <div className="cal space-y-2">
          <p className="label-mono">{main.strength === "explains" ? t("watch.why.main") : t("watch.why.mainMay")}</p>
          <p className="wt-reason" data-testid="reason">{reason(strip, main)}</p>
          <p className="flex flex-wrap items-center gap-2">{main.strength === "explains" && <Firm r={main} />}<Source r={main} /></p>
          {lens === "clinician" && <p className="text-xs text-ink-3"><span className="font-medium">{t("watch.why.apiWords")}:</span> {main.finding}</p>}
        </div>
      ) : (
        <p className="wt-reason" data-testid="reason">{strip.rate?.average_bpm != null ? t("watch.why.none") : t("watch.why.noneShort")}</p>
      )}
      {rest.length > 0 && (
        <div>
          <h3 className="label-mono mb-1.5">{t("watch.why.also")}</h3>
          <ul className="space-y-2">
            {rest.map((r) => (
              <li key={r.id} className="text-sm text-ink-2">
                {reason(strip, r)}
                <span className="mt-1 flex flex-wrap items-center gap-2"><Firm r={r} /><Source r={r} /></span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {lens !== "me" && ex.limits_used && <p className="text-xs text-ink-3"><span className="font-medium">{t("watch.why.limitsUsed")}:</span> {ex.limits_used}</p>}
    </section>
  );
}

/** What the strip still shows: rate, early beats and their patterns, regularity, noise. */
export function Shows({ strip }: { strip: WatchStrip }) {
  const t = useT();
  const b = strip.beats, r = strip.rate;
  const avg = r?.average_bpm, lo = r?.min_bpm, hi = r?.max_bpm;
  const pats = [
    b.couplets > 0 && t("watch.shows.couplets", { n: b.couplets }),
    b.bigeminy && t("watch.shows.bigeminy"),
    b.trigeminy && t("watch.shows.trigeminy"),
  ].filter(Boolean) as string[];
  const items = [
    avg == null ? t("watch.shows.noRate") : lo != null && hi != null
      ? t("watch.shows.rate", { v: Math.round(avg), lo: Math.round(lo), hi: Math.round(hi) }) : t("watch.shows.rateOnly", { v: Math.round(avg) }),
    !b.classifier ? t("watch.shows.untyped") : b.early_beats === 0 ? t("watch.shows.earlyNone")
      : t(b.early_beats === 1 ? "watch.shows.earlyOne" : "watch.shows.early", { n: b.early_beats, s: b.counts.S ?? 0, v: b.counts.V ?? 0 }),
    pats.length ? t("watch.shows.patterns", { list: pats.join(", ") }) : null,
    strip.irregularity?.verdict ? t("watch.shows.regular", { verdict: strip.irregularity.verdict }) : null,
    strip.noise?.noisy_seconds > 0 ? t("watch.shows.noisy", { s: +strip.noise.noisy_seconds.toFixed(1) }) : t("watch.shows.clean"),
  ].filter(Boolean) as string[];
  return (
    <section className="wt-sec" aria-labelledby="ws-shows" data-testid="shows">
      <h2 id="ws-shows" className="title-sub">{t("watch.shows.title")}</h2>
      <ul className="wt-list">{items.map((x) => <li key={x}>{x}</li>)}</ul>
    </section>
  );
}

/** The rhythm reading from lead I: likely rhythms for everyone, the full table for the Clinician. */
export function RhythmPanel({ strip }: { strip: WatchStrip }) {
  const t = useT();
  const lens = useLens();
  const rh = strip.rhythm;
  const st = rh?.statements ?? [];
  const read = rh?.status === "ok" || rh?.status === "caution";
  const likely = st.filter((s) => s.call === "likely");
  const unsure = st.filter((s) => s.call === "can't tell").length;
  const auc = rh?.leads?.test_macro_auc;
  const call = (c: string | null) => (c === "likely" ? t("watch.rhythm.calls.likely") : c === "unlikely" ? t("watch.rhythm.calls.unlikely") : c === "can't tell" ? t("watch.rhythm.calls.cantTell") : t("watch.rhythm.calls.none"));
  return (
    <section className="wt-sec" aria-labelledby="ws-rhythm" data-testid="rhythm">
      <div>
        <h2 id="ws-rhythm" className="title-sub">{t("watch.rhythm.title")}</h2>
        <p className="text-sm text-ink-2">{t("watch.rhythm.hint")}</p>
      </div>
      {!read ? (
        <p className="text-ink-2">{rh?.status === "refused" && rh.reason ? t("watch.rhythm.refused", { reason: rh.reason }) : t("watch.rhythm.unavailable")}</p>
      ) : (
        <>
          {likely.length ? (
            <ul className="flex flex-wrap gap-2">{likely.map((s) => <li key={s.code} className="chip">{t("watch.rhythm.likely")}: {s.name}{lens !== "me" ? ` · ${s.probability.toFixed(2)}` : ""}</li>)}</ul>
          ) : <p className="text-ink-2">{t("watch.rhythm.none")}</p>}
          {lens !== "me" && unsure > 0 && <p className="text-sm text-ink-3">{t("watch.rhythm.cantTell", { n: unsure })}</p>}
          {auc != null && <p className="text-sm text-ink-3">{t("watch.rhythm.auc", { auc: auc.toFixed(3) })}</p>}
          {lens === "clinician" && st.length > 0 && (
            <div ref={facts} data-stack className="tbl" tabIndex={0} role="region" aria-label={t("watch.rhythm.table")}>
              <table style={{ minWidth: 520 }}>
                <thead><tr>
                  <th scope="col">{t("watch.rhythm.col.name")}</th><th scope="col">{t("watch.rhythm.col.p")}</th>
                  <th scope="col">{t("watch.rhythm.col.cut")}</th><th scope="col">{t("watch.rhythm.col.call")}</th>
                  <th scope="col">{t("watch.rhythm.col.auc")}</th>
                </tr></thead>
                <tbody>
                  {st.map((s) => (
                    <tr key={s.code}>
                      <td>{s.name}</td><td className="n">{s.probability.toFixed(3)}</td>
                      <td className="n">{s.threshold == null ? "–" : s.threshold.toFixed(3)}</td><td>{call(s.call)}</td>
                      <td className="n">{s.test_auc == null ? "–" : s.test_auc.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** What this can't tell, said plainly. The PAC line uses the classifier's own test number kept with the strip. */
export function Limits({ meta, strip }: { meta: StripMeta; strip: WatchStrip }) {
  const t = useT();
  const lens = useLens();
  const bt = meta.beatTest;
  return (
    <section className="wt-sec" aria-labelledby="ws-limits" data-testid="limits">
      <h2 id="ws-limits" className="title-sub">{t("watch.limits.title")}</h2>
      <ul className="wt-list">
        <li data-testid="pac-limit">{bt ? t("watch.limits.pac", { n: oneIn(bt.pacSe) }) : t("watch.limits.pacNoCard")}</li>
        {bt && lens !== "me" && <li>{t("watch.limits.pvc", { se: pct(bt.pvcSe) })}</li>}
        <li>{t("watch.limits.oneLead")}</li>
        <li>{t("watch.limits.notDiagnosis")}</li>
      </ul>
      {strip.explanation?.applies && (
        <>
          <h3 className="label-mono pt-2">{t("watch.limits.cannotTitle")}</h3>
          <ul className="wt-list">
            <li>{t("watch.limits.cannot.device")}</li>
            <li>{t("watch.limits.cannot.rhythms")}</li>
            <li>{t("watch.limits.cannot.algorithm")}</li>
          </ul>
        </>
      )}
    </section>
  );
}

/** Clinician: the AAMI numbers, the irregularity method and numbers, every rule that fired with its source. */
export function Methods({ meta, strip }: { meta: StripMeta; strip: WatchStrip }) {
  const t = useT();
  const bt = meta.beatTest;
  const irr = strip.irregularity;
  const rh = strip.rhythm;
  const rules = whyOf(strip).all;
  return (
    <section className="wt-sec" aria-labelledby="ws-methods" data-testid="methods">
      <h2 id="ws-methods" className="title-sub">{t("watch.clinician.title")}</h2>
      <p className="text-ink-2">{bt ? t("watch.clinician.beats", { model: bt.model, test: bt.test, pvcSe: pct(bt.pvcSe), pvcPpv: pct(bt.pvcPpv), pacSe: pct(bt.pacSe), pacPpv: pct(bt.pacPpv) }) : t("watch.clinician.noCard")}</p>
      {irr?.nrmssd != null && (
        <p className="text-ink-2">{t("watch.clinician.irregularity", { nrmssd: irr.nrmssd.toFixed(3), tpr: irr.turning_point_ratio == null ? "–" : irr.turning_point_ratio.toFixed(2), n: irr.clean_rr ?? 0, verdict: irr.verdict ?? "–" })}</p>
      )}
      {irr?.method && <p className="text-xs text-ink-3">{t("watch.clinician.method", { method: methodWords(irr.method) })}</p>}
      {rh?.model && rh.leads?.test_macro_auc != null && <p className="text-ink-2">{t("watch.clinician.rhythmModel", { model: rh.model.name, version: rh.model.version, auc: rh.leads.test_macro_auc.toFixed(3) })}</p>}
      {strip.display?.filter && <p className="text-xs text-ink-3">{t("watch.clinician.filter", { fs: strip.display.fs, filter: strip.display.filter })}</p>}
      {rules.length > 0 && (
        <>
          <h3 className="label-mono pt-2">{t("watch.clinician.rules")}</h3>
          <ul className="space-y-2">
            {rules.map((r) => (
              <li key={r.id} className="text-ink-2">
                <span className="font-mono text-xs text-ink">{r.id}</span> · {r.strength}: {r.finding}
                <span className="block"><Source r={r} /></span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** Calm by design: "nothing changed since your last strip" side by side, or what changed, and the coach. */
export function CalmPanel({ calm, meta }: { calm: Calm; meta: StripMeta }) {
  const t = useT();
  const said = useSaid();
  const early = useEarlyText();
  const rate = useRateText();
  if (!calm.previous || !calm.change) return null;
  const p = calm.previous, c = calm.change;
  const what = [
    c.label === "changed" && t("watch.calm.what.label"),
    c.rate === "up" && t("watch.calm.what.rateUp", { d: Math.round(Math.abs(c.rateDiff!)) }),
    c.rate === "down" && t("watch.calm.what.rateDown", { d: Math.round(Math.abs(c.rateDiff!)) }),
    c.early === "up" && t("watch.calm.what.earlyUp", { a: p.early, b: meta.early }),
    c.early === "down" && t("watch.calm.what.earlyDown", { a: p.early, b: meta.early }),
  ].filter(Boolean) as string[];
  const gap = Math.round((Date.parse(meta.recorded ?? meta.savedAt) - Date.parse(p.recorded ?? p.savedAt)) / 60_000);
  const Side = ({ m, head }: { m: StripMeta; head: string }) => (
    <div>
      <p className="label-mono">{head}</p>
      <p className="title-item">{said(m)}</p>
      <p className="text-ink-2">{early(m)}</p>
      {rate(m) && <p className="font-mono text-xs tabular-nums text-ink-2">{rate(m)}</p>}
    </div>
  );
  return (
    <section className="wt-sec wt-same" data-testid="calm" aria-labelledby="ws-calm">
      <h2 id="ws-calm" className="title-sub">
        {c.unchanged ? t("watch.calm.sameTitle") : t("watch.calm.changedTitle", { m: gap })}
      </h2>
      <div className="wt-pair">
        <Side m={p} head={t("watch.calm.previous", { time: stripTime(p.recorded) })} />
        <MoveRight size={20} aria-hidden />
        <Side m={meta} head={t("watch.calm.this", { time: stripTime(meta.recorded) })} />
      </div>
      <p className="text-ink-2">{c.unchanged ? t("watch.calm.sameBody", { m: gap }) : t("watch.calm.changedBody", { what: what.join(", ") })}</p>
      {calm.advice && <p className="font-medium text-ink" data-testid="calm-advice">{calm.advice === "stop" ? t("watch.calm.stop", { n: calm.position, m: calm.minutes }) : t("watch.calm.onceMore")}</p>}
      {calm.advice && <p className="text-sm text-ink-2">{t("watch.calm.unwell")}</p>}
      <details className="text-xs text-ink-3"><summary className="cursor-pointer">{t("watch.calm.ruleTitle")}</summary><p className="mt-1">{t("watch.calm.rule")}</p></details>
    </section>
  );
}
