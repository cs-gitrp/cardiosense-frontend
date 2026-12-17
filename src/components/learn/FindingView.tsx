"use client";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { SOURCES, findingFor, type Care } from "@/lib/cardiosense/findings";
import { GROUPS } from "@/lib/cardiosense/findings/library";
import {
  MODEL_TEST, PREVALENCE, auc3, caught, count, modelTestFor, nameFor, per100, prevalenceFor, share,
} from "@/lib/cardiosense/findings/atlas";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";
import { ExampleEcgs } from "./ExampleEcgs";

const CARE_STYLE: Record<Care, string> = {
  calm: "border-line bg-surface-2 text-ink-2",
  mention: "border-line-strong bg-surface-2 text-ink",
  soon: "border-[color:var(--call-unsure-line)] bg-unsure-soft text-unsure",
  urgent: "border-[color:var(--heart-line)] bg-heart-soft text-likely",
};

function Section({ title, children, id }: { title: string; children: React.ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className="panel space-y-2 px-5 py-4">
      <h2 id={id} className="font-display text-base font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

function Common({ code }: { code: string }) {
  const t = useT();
  const lens = useLens();
  const p = prevalenceFor(code);
  if (!p) return null;
  const per = per100(p.share);
  const total = count(PREVALENCE.records);
  return (
    <Section title={t("learn.page.common")} id="common-h">
      <p className="text-[14px] leading-relaxed text-ink-2">
        {lens === "clinician"
          ? t("learn.page.commonClin", {
            n: count(p.records), total, share: share(p.share, 2), rank: p.rank, of: Object.keys(PREVALENCE.statements).length,
            test: count(p.testRecords), testTotal: count(PREVALENCE.testRecords),
          })
          : per != null
            ? t("learn.page.commonMe", { n: count(p.records), total, per })
            : t("learn.page.commonMeRare", { n: count(p.records), total })}
      </p>
      <p className="text-[13px] text-ink-3">{t("learn.page.commonNote")}</p>
    </Section>
  );
}

function Model({ code }: { code: string }) {
  const t = useT();
  const lens = useLens();
  const m = modelTestFor(code);
  if (!m) return null;
  const c = caught(m);
  const pct1 = (v: number | null) => (v == null ? "–" : share(v));
  return (
    <Section title={t("learn.page.model")} id="model-h">
      {m.tooFew ? (
        <p className="text-[14px] leading-relaxed text-ink-2">{t("learn.page.tooFew", { n: m.positives })}</p>
      ) : lens !== "clinician" ? (
        <div className="space-y-1.5 text-[14px] leading-relaxed text-ink-2">
          {c != null && m.ppv != null ? (
            <>
              <p>{t("learn.page.meCaught", { positives: m.positives, caught: c })}</p>
              <p>{t("learn.page.mePpv", { ppv: Math.round(m.ppv * 100) })}</p>
            </>
          ) : (
            <p>{t("learn.page.noCutoff")}</p>
          )}
          {lens === "learner" && <p className="text-[13px] text-ink-3">{t("learn.page.learnerAuc", { auc: auc3(m.auc) })}</p>}
        </div>
      ) : null}
      {lens === "clinician" && (
        <>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
            <dt className="text-ink-3">{t("learn.page.aucCi")}</dt>
            <dd className="font-mono text-ink">{auc3(m.auc)} ({auc3(m.aucCi95[0])}–{auc3(m.aucCi95[1])})</dd>
            <dt className="text-ink-3">{t("learn.page.positives")}</dt>
            <dd className="font-mono text-ink">{count(m.positives)} / {count(m.n)}</dd>
            {!m.tooFew && (
              <>
                <dt className="text-ink-3">{t("learn.page.sensitivity")}</dt>
                <dd className="font-mono text-ink">{pct1(m.sensitivity)}</dd>
                <dt className="text-ink-3">{t("learn.page.specificity")}</dt>
                <dd className="font-mono text-ink">{pct1(m.specificity)}</dd>
                <dt className="text-ink-3">{t("learn.page.ppv")}</dt>
                <dd className="font-mono text-ink">{pct1(m.ppv)}</dd>
                <dt className="text-ink-3">{t("learn.page.cutoff")}</dt>
                <dd className="font-mono text-ink">{m.threshold == null ? t("learn.page.none") : m.threshold.toFixed(3)}</dd>
              </>
            )}
          </dl>
          <p className="text-[12px] leading-relaxed text-ink-3">
            {t("learn.page.modelFrom", { bundle: MODEL_TEST.bundle, dataset: MODEL_TEST.dataset, rule: MODEL_TEST.thresholdRule, min: MODEL_TEST.minPositives })}
          </p>
          <Link href="/evidence" className="inline-flex items-center gap-1 text-[13px] font-medium text-heart hover:underline">
            {t("learn.page.evidence")} <ArrowRight size={13} aria-hidden />
          </Link>
        </>
      )}
    </Section>
  );
}

/** One atlas page: the finding in plain words (by lens and language), real examples, and its numbers. */
export function FindingView({ code }: { code: string }) {
  const t = useT();
  const lens = useLens();
  const lang = useLang();
  const f = findingFor(code);
  if (!f) return null;
  const p = prevalenceFor(code);

  return (
    <article className="space-y-6">
      <Link href="/learn" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-3 hover:text-heart">
        <ArrowLeft size={15} aria-hidden /> {t("learn.page.back")}
      </Link>

      <header className="max-w-3xl space-y-3">
        <p className="label-mono">{GROUPS[f.group][lang]}</p>
        <h1 className="display-l break-words text-ink">{nameFor(code)}</h1>
        {lens === "clinician" && (
          <p className="font-mono text-[13px] text-ink-3">
            {code}{p && <> · SCP-ECG: {p.description} · {p.kind}</>}
          </p>
        )}
      </header>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section aria-labelledby="meaning-h" className="space-y-3">
          <h2 id="meaning-h" className="sr-only">{t("learn.page.meaning")}</h2>
          <p className="text-[17px] leading-relaxed text-ink">{f.me[lang]}</p>
          {lens !== "me" && (
            <div className="rounded-[12px] border border-line bg-surface-2 px-4 py-3 text-[14px] leading-relaxed text-ink-2">
              <p className="label-mono mb-1">{lens === "clinician" ? t("learn.page.criteria") : t("learn.page.spot")}</p>
              <p>{f.spot}</p>
            </div>
          )}
        </section>
        <section aria-labelledby="care-h" className="panel space-y-2 px-5 py-4">
          <h2 id="care-h" className="font-display text-base font-semibold text-ink">{t("learn.page.care")}</h2>
          <span className={cn("chip", CARE_STYLE[f.care])}>{t(`reading.care.${f.care}`)}</span>
          <p className="text-[14px] leading-relaxed text-ink-2">{t(`learn.page.careBody.${f.care}`)}</p>
        </section>
      </div>

      <ExampleEcgs code={code} />

      <div className="grid gap-5 md:grid-cols-2">
        <Common code={code} />
        <Model code={code} />
      </div>

      <section aria-labelledby="src-h" className="space-y-2">
        <h2 id="src-h" className="font-display text-base font-semibold text-ink">{t("learn.page.sources")}</h2>
        <ul className="space-y-1.5 text-[13.5px]">
          {f.sources.map((id) => (
            <li key={id}>
              <a href={SOURCES[id].url} target="_blank" rel="noopener noreferrer" className="text-ink-2 underline decoration-line-strong underline-offset-2 hover:text-heart">
                {SOURCES[id].title}
              </a>
              {lens === "clinician" && <span className="text-ink-3">. {SOURCES[id].ref}</span>}
            </li>
          ))}
        </ul>
      </section>

      <aside className="panel flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="max-w-2xl">
          <h2 className="font-display text-base font-semibold text-ink">{t("learn.page.habits")}</h2>
          <p className="mt-0.5 text-sm text-ink-2">{t("learn.page.habitsBody")}</p>
        </div>
        <Link href="/learn/habits" className="btn-secondary">
          {t("learn.index.habitsLink")} <ArrowRight size={15} aria-hidden />
        </Link>
      </aside>
    </article>
  );
}
