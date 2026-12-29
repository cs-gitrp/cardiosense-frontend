"use client";
/** One specimen's page: the finding in plain words (by lens and language), its beat over a usual one, its numbers drawn
 *  to scale, real recordings in full, and the next specimens in the guide. */
import { Explain } from "@/components/system/Explain";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { SOURCES, aboutFinding, findingFor, type Finding } from "@/lib/cardiosense/findings";
import { GROUPS } from "@/lib/cardiosense/findings/library";
import {
  MODEL_TEST, PREVALENCE, auc3, count, modelTestFor, nameFor, per100, prevalenceFor, share,
} from "@/lib/cardiosense/findings/atlas";
import { inTesting } from "@/lib/cardiosense/words";
import { learnHref } from "@/lib/cardiosense/findings/slug";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";
import { IN_ORDER, loadBeats, type Beat } from "./beats";
import { ExampleEcgs } from "./ExampleEcgs";
import { MissingBeat } from "./MissingBeat";
import { Specimen } from "./Specimen";
import { FullText } from "./FullText";
import { WasClear } from "@/components/system/WasClear";
import { Trace } from "./Trace";
import "./learn.css";

/** A count drawn to scale: one mark for each, the ones that count inked. Past 200 the marks would blur, so it is one line. */
function Marks({ of, on }: { of: number; on: number }) {
  if (of > 200) return <span className="sp-marks sp-marks-line" aria-hidden><i style={{ width: `${(on / of) * 100}%` }} /></span>;
  return <span className="sp-marks" aria-hidden>{Array.from({ length: of }, (_, i) => <i key={i} data-on={i < on ? "" : undefined} />)}</span>;
}

function Figure({ big, unit, marks, children }: { big: React.ReactNode; unit: string; marks?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="sp-fig">
      <p className="sp-big"><b>{big}</b> {unit}</p>
      {marks}
      {children}
    </div>
  );
}

function Common({ code }: { code: string }) {
  const t = useT(), lens = useLens(), p = prevalenceFor(code);
  if (!p) return null;
  const per = per100(p.share), total = count(PREVALENCE.records), clinician = lens === "clinician";
  return (
    <section aria-labelledby="common-h">
      <h2 id="common-h">{t("learn.page.common")}</h2>
      <Figure big={clinician ? share(p.share, 2) : per ?? t("learn.page.rare")} unit={clinician ? "" : t("learn.page.in100")} marks={<Marks of={100} on={per ?? 0} />}>
        <p>
          {clinician
            ? t("learn.page.commonClin", {
              n: count(p.records), total, share: share(p.share, 2), rank: p.rank, of: Object.keys(PREVALENCE.statements).length,
              test: count(p.testRecords), testTotal: count(PREVALENCE.testRecords),
            })
            : per != null
              ? t("learn.page.commonMe", { n: count(p.records), total, per })
              : t("learn.page.commonMeRare", { n: count(p.records), total })}
        </p>
        <p className="sp-fine">{t("learn.page.commonNote")}</p>
      </Figure>
    </section>
  );
}

function Model({ code }: { code: string }) {
  const t = useT(), lens = useLens(), m = modelTestFor(code);
  if (!m) return null;
  const said = inTesting({ code }), c = said.right, sure = said.right != null && said.calls ? Math.round((said.right / said.calls) * 100) : null, pct1 = (v: number | null) => (v == null ? "–" : share(v));
  const rates = [["sensitivity", m.sensitivity], ["specificity", m.specificity], ["ppv", m.ppv]] as const;
  return (
    <section aria-labelledby="model-h" className="sp-model">
      <h2 id="model-h">{t("learn.page.model")}</h2>
      {lens === "clinician" ? (
        <>
          <dl className="sp-dl">
            <div data-wide=""><dt>{t("learn.page.aucCi")}</dt><dd>{auc3(m.auc)} ({auc3(m.aucCi95[0])}–{auc3(m.aucCi95[1])})</dd></div>
            <div data-short=""><dt>{t("learn.page.positives")}</dt><dd>{count(m.positives)} / {count(m.n)}</dd></div>
            {!m.tooFew && <div data-short=""><dt>{t("learn.page.cutoff")}</dt><dd>{m.threshold == null ? t("learn.page.none") : m.threshold.toFixed(3)}</dd></div>}
            {!m.tooFew && rates.map(([k, v]) => <div key={k}><dt>{t(`learn.page.${k}`)}</dt><dd>{pct1(v)}</dd>{v != null && <Marks of={1000} on={v * 1000} />}</div>)}
          </dl>
          {m.tooFew && <p>{t("learn.page.tooFew", { n: m.positives })}</p>}
          <p className="sp-fine">{t("learn.page.modelFrom", { bundle: MODEL_TEST.bundle, dataset: MODEL_TEST.dataset.split(",")[0], rule: MODEL_TEST.thresholdRule, min: MODEL_TEST.minPositives })}</p>
          <Link href="/evidence" className="pen-link">{t("learn.page.evidence")}</Link>
        </>
      ) : m.tooFew ? (
        <Figure big={m.positives} unit={t("learn.page.testEcgs")} marks={<Marks of={m.positives} on={0} />}>
          <p>{t("learn.page.tooFew", { n: m.positives })}</p>
        </Figure>
      ) : c != null && sure != null ? (
        <div className="sp-two">
          <Figure big={c} unit={t("learn.page.of", { n: m.positives })} marks={<Marks of={m.positives} on={c} />}>
            <p>{t("learn.page.meCaught", { positives: m.positives, caught: c, word: said.word })}</p>
          </Figure>{" "}
          <Figure big={sure} unit={t("learn.page.in100")} marks={<Marks of={100} on={sure} />}>
            <p>{t("learn.page.mePpv", { ppv: sure, word: said.word })}</p>
          </Figure>
        </div>
      ) : (
        <p className="sp-plain">{t("learn.page.noCutoff")}</p>
      )}
      {lens === "learner" && !m.tooFew && <p className="sp-fine">{t("learn.page.learnerAuc", { auc: auc3(m.auc) })}</p>}
    </section>
  );
}

/** The neighbours in the guide, as their own traces: the way onward. They load when you come near them. */
function Onward({ code }: { code: string }) {
  const t = useT(), box = useRef<HTMLElement>(null), [beats, setBeats] = useState<Record<string, Beat> | null>(null), [on, setOn] = useState<string | null>(null);
  const i = IN_ORDER.findIndex((f) => f.code === code), n = IN_ORDER.length, prev = IN_ORDER[(i - 1 + n) % n], next = IN_ORDER[(i + 1) % n];
  useEffect(() => {
    if (!box.current || typeof IntersectionObserver === "undefined") return;
    let live = true;
    const touch = !window.matchMedia?.("(hover: hover)").matches;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); loadBeats().then((b) => { if (live) setBeats(b); }).catch(() => { /* the names still lead on */ }); } }, { rootMargin: "600px" });
    const mid = !touch ? null : new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setOn((e.target as HTMLElement).dataset.code ?? null); }, { rootMargin: "-46% 0px -46% 0px" });
    io.observe(box.current); box.current.querySelectorAll("a").forEach((a) => mid?.observe(a));
    return () => { live = false; io.disconnect(); mid?.disconnect(); };
  }, [code]);
  const way = (f: Finding, word: string, back: boolean) => (
    <Link href={learnHref(f.code)} className="sp-way" data-code={f.code} data-back={back ? "" : undefined} data-on={on === f.code ? "" : undefined}
      onPointerEnter={(e) => { if (e.pointerType === "mouse") setOn(f.code); }} onPointerLeave={(e) => { if (e.pointerType === "mouse") setOn(null); }} onFocus={() => setOn(f.code)} onBlur={() => setOn(null)}>
      <span className="sp-way-trace"><Trace code={f.code} beat={beats?.[f.code]} on={on === f.code} /></span>
      <span className="sp-way-word">{back && <ArrowLeft size={16} aria-hidden />} {word} {!back && <ArrowRight size={16} aria-hidden />}</span>
      <b>{nameFor(f.code)}</b>
    </Link>
  );
  return <nav className="sp-onward" ref={box} aria-label={t("learn.index.title")}>{way(prev, t(i ? "learn.page.prev" : "learn.page.last"), true)}{way(next, t(i < n - 1 ? "learn.page.next" : "learn.page.again"), false)}</nav>;
}

export function FindingView({ code }: { code: string }) {
  const t = useT(), lens = useLens(), lang = useLang(), f = findingFor(code);
  if (!f) return null;
  const p = prevalenceFor(code), name = nameFor(code);
  return (
    <article className="lx sp-page">
      <header className="sp-open">
        <div className="sp-words">
          <Link href="/learn" className="sp-back"><ArrowLeft size={16} aria-hidden /> {t("learn.page.back")}</Link>
          <p className="kick">{GROUPS[f.group][lang]}</p>
          <h1 className={name.length > 26 ? "display-l sp-long" : "display-l"}>{name}</h1>
          {lens === "clinician" && <p className="sp-code font-mono">{code}{p && <> · SCP-ECG: {p.description} · {p.kind}</>}</p>}
          <h2 className="sr-only">{t("learn.page.meaning")}</h2>
          <p className="lede"><Explain>{aboutFinding(f, lang)}</Explain></p>
          <section aria-labelledby="care-h" className="sp-care" data-care={f.care}>
            <h2 id="care-h">{t("learn.page.care")}</h2>
            <p className="sp-care-word"><i aria-hidden />{t(`reading.care.${f.care}`)}</p>
            <p>{t(`learn.page.careBody.${f.care}`)}</p>
          </section>
        </div>
        <Specimen code={code} />
      </header>

      {lens !== "me" && (
        <section className="sp-spot" aria-labelledby="spot-h">
          <h2 id="spot-h" className="display-m">{lens === "clinician" ? t("learn.page.criteria") : t("learn.page.spot")}</h2>
          <p><Explain>{f.spot}</Explain></p>
        </section>
      )}

      {code === "2AVB" && <MissingBeat />}

      <FullText code={code} />

      <div className="sp-figs"><Common code={code} /><Model code={code} /></div>

      <ExampleEcgs code={code} />

      <div className="sp-end">
        <section aria-labelledby="src-h">
          <h2 id="src-h" className="display-m">{t("learn.page.sources")}</h2>
          <ul>
            {f.sources.map((id) => (
              <li key={id}>
                <a href={SOURCES[id].url} target="_blank" rel="noopener noreferrer">{SOURCES[id].title}</a>
                {lens === "clinician" && <span>. {SOURCES[id].ref}</span>}
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="habits-h">
          <h2 id="habits-h" className="display-m">{t("learn.page.habits")}</h2>
          <p>{t("learn.page.habitsBody")}</p>
          <Link href="/learn/habits" className="pen-link">{t("learn.index.habitsLink")}</Link>
        </section>
      </div>

      <WasClear page={learnHref(code)} />

      <Onward code={code} />
    </article>
  );
}
