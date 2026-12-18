"use client";
import { useEffect, useRef } from "react";
import { Markdown } from "@/components/system/Markdown";
import { CARDS, COMMIT, ENTRIES, PROTOCOL, entryFor, type Card, type Status } from "@/lib/cardiosense/hood/research";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";

const STATUS_STYLE: Record<Status, string> = {
  negative: "border-[color:var(--heart-line)] bg-heart-soft text-ink",
  notAdopted: "border-[color:var(--heart-line)] bg-heart-soft text-ink",
  done: "bg-ok-soft text-ink",
  partial: "bg-unsure-soft text-ink",
  running: "bg-surface-2 text-ink-2",
};

/** Tables inside rendered Markdown scroll sideways on phones: make each scrolling box reachable by keyboard. */
function useFocusableScrollers() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelectorAll<HTMLElement>(".overflow-x-auto").forEach((el) => {
      el.tabIndex = 0;
    });
  });
  return ref;
}

function ResearchCard({ c }: { c: Card }) {
  const t = useT();
  const e = entryFor(c);
  return (
    <article className="panel flex flex-col gap-3 p-5" aria-labelledby={`card-${c.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={cn("chip", STATUS_STYLE[c.status])}>{t(`hood.research.status.${c.status}`)}</span>
        <span className="font-mono text-[11px] text-ink-3">{t("hood.research.ruleOn", { date: c.ruleDate })}</span>
      </div>
      <h2 id={`card-${c.id}`} className="font-display text-lg font-semibold text-ink">{t(`hood.research.cards.${c.id}.title`)}</h2>
      <dl className="space-y-2 text-sm">
        <div><dt className="label-mono">{t("hood.research.question")}</dt><dd className="text-ink-2">{t(`hood.research.cards.${c.id}.q`)}</dd></div>
        <div><dt className="label-mono">{t("hood.research.rule")}</dt><dd className="text-ink-2">{t(`hood.research.cards.${c.id}.rule`)}</dd></div>
        <div><dt className="label-mono">{t("hood.research.result")}</dt><dd className="text-ink">{t(`hood.research.cards.${c.id}.result`, c.slots)}</dd></div>
      </dl>
      {e && (
        <details className="mt-auto rounded-[10px] border border-line px-3 py-2">
          <summary className="cursor-pointer text-sm font-medium text-heart">{t("hood.research.readEntry")}</summary>
          <div className="mt-3"><Markdown source={e.body} /></div>
        </details>
      )}
      {c.protocol && (
        <details className="rounded-[10px] border border-line px-3 py-2">
          <summary className="cursor-pointer text-sm font-medium text-heart">{t("hood.research.protocol")}</summary>
          <div className="mt-3"><Markdown source={PROTOCOL} /></div>
        </details>
      )}
    </article>
  );
}

export default function Research() {
  const t = useT();
  const lens = useLens();
  const ref = useFocusableScrollers();
  return (
    <div ref={ref} className="space-y-10">
      <header className="max-w-3xl space-y-3">
        <p className="label-mono">{t("hood.research.eyebrow")}</p>
        <h1 className="display-l text-ink">{t("hood.research.title")}</h1>
        <p className="text-ink-2">{t(`hood.research.lead.${lens}`, { commit: COMMIT })}</p>
        <p className="text-sm text-ink-3">{t("hood.research.preprints")}</p>
      </header>
      <section aria-label={t("hood.research.title")} className="grid gap-4 md:grid-cols-2">
        {CARDS.map((c) => <ResearchCard key={c.id} c={c} />)}
      </section>
      <section aria-labelledby="log-h" className="space-y-3">
        <h2 id="log-h" className="display-m text-ink">{t("hood.research.allTitle")}</h2>
        <p className="max-w-3xl text-sm text-ink-2">{t("hood.research.allLead")}</p>
        <ul className="space-y-2" data-testid="log">
          {ENTRIES.map((e) => (
            <li key={`${e.date}-${e.title}`}>
              <details className="panel px-4 py-3">
                <summary className="cursor-pointer text-sm">
                  <span className="font-mono text-xs text-ink-3">{e.date}</span> <span className="font-medium text-ink">{e.title}</span>
                </summary>
                <div className="mt-3"><Markdown source={e.body} /></div>
              </details>
            </li>
          ))}
          <li>
            <details className="panel px-4 py-3">
              <summary className="cursor-pointer text-sm font-medium text-ink">{t("hood.research.protocolTitle")}</summary>
              <div className="mt-3"><Markdown source={PROTOCOL} /></div>
            </details>
          </li>
        </ul>
      </section>
    </div>
  );
}
