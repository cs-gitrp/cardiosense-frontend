"use client";
import { Explain } from "@/components/system/Explain";
import { useId, useState } from "react";
import Link from "next/link";
import { auc, groupCalls, pct } from "@/lib/cardiosense/reading";
import { howSure, inTesting } from "@/lib/cardiosense/words";
import { CARE_ORDER, SOURCES, aboutFinding, findingFor, urgentLikely, type Care } from "@/lib/cardiosense/findings";
import { learnHref } from "@/lib/cardiosense/findings/slug";
import { lostBeats } from "@/lib/see";
import type { Analysis, Criteria, Statement } from "@/lib/cardiosense/types";
import { WhyWalk } from "./WhyWalk";
import { CriteriaNote } from "./Criteria";
import type { Key } from "@/lib/i18n";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";

type GroupKey = "likely" | "possible" | "cantTell" | "unlikely" | "uncalled";

const TONE: Record<GroupKey, { bar: string; text: string }> = {
  likely: { bar: "bg-likely-mark", text: "text-likely" },
  possible: { bar: "bg-unsure-mark", text: "text-unsure" },
  cantTell: { bar: "bg-unsure-mark", text: "text-unsure" },
  unlikely: { bar: "bg-unlikely-mark", text: "text-unlikely" },
  uncalled: { bar: "bg-ink-3", text: "text-ink-2" },
};

const CARE_STYLE: Record<Care, string> = {
  calm: "border-line bg-surface-2 text-ink-2",
  mention: "border-line-strong bg-surface-2 text-ink",
  soon: "border-[color:var(--call-unsure-line)] bg-unsure-soft text-unsure",
  urgent: "border-[color:var(--heart-line)] bg-heart-soft text-likely",
};

function CareChip({ care }: { care: Care }) {
  const t = useT();
  return <span className={cn("chip shrink-0", CARE_STYLE[care])}>{t(`reading.care.${care}`)}</span>;
}

function Bar({ s, group }: { s: Statement; group: GroupKey }) {
  const p = Math.min(1, Math.max(0, s.probability));
  return (
    <div className="relative h-1.5 flex-1 rounded-full bg-surface-3" role="img"
      aria-label={`Probability ${pct(s.probability)}${s.threshold != null ? `, cut-off ${pct(s.threshold)}` : ""}`}>
      <div className={cn("absolute inset-y-0 left-0 rounded-full", TONE[group].bar)} style={{ width: `${Math.max(p * 100, 1.5)}%` }} />
      {s.threshold != null && (
        <div className="absolute -top-1 -bottom-1 w-px bg-ink/60" style={{ left: `${Math.min(100, s.threshold * 100)}%` }} />
      )}
    </div>
  );
}

/** One finding, told by the current lens. */
export function StatementRow({ s, group, criteria, measured = true, analysis }: { s: Statement; group: GroupKey; criteria?: Criteria | null; analysis?: Analysis; /** false: how often it was right wasn't measured for this kind of recording */ measured?: boolean }) {
  const lens = useLens();
  const lang = useLang();
  const t = useT();
  const f = findingFor(s.code);
  const [open, setOpen] = useState((group === "likely" || group === "possible") && lens !== "clinician");
  const detailId = useId();
  const called = group === "likely" || group === "possible", test = called ? inTesting(s, measured) : null, sure = called ? howSure(s, measured) : null;
  // plain words are written to someone whose ECG shows it; under any other call they say so first, and "normal" says nothing
  const showPlain = lens !== "clinician" && f, there = group === "likely", quiet = showPlain && !there && s.code === "NORM";

  const lost = s.code === "2AVB" && analysis ? lostBeats(analysis) : null;

  return (
    <li className="finding" data-guide-field={`diagnosis.statements.${s.code}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="finding-name">{s.name}</span>
            {lens === "clinician" && <span className="font-mono text-xs text-ink-3">{s.code}</span>}
            {f && <Link href={learnHref(s.code)} className="text-xs font-medium text-ink-3 underline decoration-line underline-offset-2 hover:text-heart">{t("learn.learnAbout")}</Link>}
          </div>
        </div>
        {(group === "likely" || group === "possible") && f && lens !== "clinician" && <CareChip care={f.care} />}
        {lens !== "me" && <span className={cn("font-mono text-sm tabular-nums", TONE[group].text)}>{pct(s.probability, lens === "clinician" ? 1 : 0)}</span>}
      </div>

      {lens !== "me" && (
        <div className="mt-2 flex items-center gap-3">
          <Bar s={s} group={group} />
          {lens === "clinician" && (
            <span className="shrink-0 font-mono text-xs text-ink-3">
              {s.threshold != null && <>{t("reading.cutoff")} {pct(s.threshold, 1)} · </>}
              {s.test_auc != null && <>{t("reading.testAuc")} {auc(s.test_auc)}</>}
            </span>
          )}
        </div>
      )}

      {sure && <p className="finding-sure">{sure}{lens === "clinician" && test?.ci95 && <span className="font-mono"> PPV {pct(test.share ?? 0, 0)} (95% CI {pct(test.ci95[0], 0)} to {pct(test.ci95[1], 0)})</span>}</p>}
      {lost && <p className="finding-sure"><b>Here the trace shows it too:</b> {lost.lost} of {lost.of} signals from the upper chambers had no beat after {lost.lost === 1 ? "it" : "them"}. <a href="#see-ladder">See them one by one</a></p>}
      {f && !quiet && (showPlain ? (
        <>
          {!open && (
            <button type="button" className="mt-1 text-xs font-medium text-ink-3 hover:text-heart" aria-expanded={false} aria-controls={detailId} onClick={() => setOpen(true)}>
              {t("reading.whatIsThis")}
            </button>
          )}
          <div id={detailId} hidden={!open} className="mt-1.5 space-y-2">
            {!there && <p className="text-sm text-ink-3">{t(`reading.notYours.${group}` as Key)}</p>}
            <p className="text-sm leading-relaxed text-ink-2"><Explain>{there ? f.me[lang] : aboutFinding(f, lang)}</Explain></p>
            {lens === "learner" && (
              <p className="rounded-sm border border-line bg-surface-2 px-3 py-2 text-xs text-ink-2">
                <span className="label-mono mr-2">{t("reading.howToSpot")}</span><Explain>{f.spot}</Explain>
              </p>
            )}
          </div>
        </>
      ) : (
        <p className="mt-1.5 text-xs leading-relaxed text-ink-3">
          <span className="font-medium text-ink-2">{t("reading.criteria")}:</span> <Explain>{f.spot}</Explain>{" "}
          <span className="whitespace-nowrap">
            [{f.sources.map((id, i) => (
              <a key={id} href={SOURCES[id].url} target="_blank" rel="noopener noreferrer" title={`${SOURCES[id].title}. ${SOURCES[id].ref}`} className="hover:text-heart">
                {i ? ", " : ""}{SOURCES[id].ref.split(" ")[0]}
              </a>
            ))}]
          </span>
        </p>
      ))}
      {group !== "unlikely" && <CriteriaNote code={s.code} criteria={criteria} />}
      {called && analysis && <WhyWalk code={s.code} name={s.name} analysis={analysis} />}
    </li>
  );
}

function Group({ group, items, open: startOpen, limit, criteria, measured, analysis }: { group: GroupKey; items: Statement[]; open: boolean; limit?: number; criteria?: Criteria | null; measured?: boolean; analysis?: Analysis }) {
  const t = useT();
  const [open, setOpen] = useState(startOpen);
  const [all, setAll] = useState(false);
  const id = useId();
  if (!items.length) return null;
  const shown = all || !limit ? items : items.slice(0, limit);
  return (
    <section className="call" data-call={group} data-open={open ? "" : undefined}>
      <button type="button" className="call-head" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <i aria-hidden />
        <span>{group === "possible" ? "Possible" : t(`reading.calls.${group}`)}</span>
        <b>{items.length}</b>
        <svg viewBox="0 0 24 12" width="24" height="12" aria-hidden><path d={open ? "M2 9 L12 2 L22 9" : "M2 3 L12 10 L22 3"} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <div id={id} hidden={!open} className="call-body">
        <p className="call-hint">{group === "possible" ? "The models flagged these, but on test ECGs a flag like this was mostly a false alarm. They are shown because a rare finding can still matter: ask, don't worry." : t(`reading.calls.${group}Hint`)}</p>
        <ul>
          {shown.map((s) => <StatementRow key={s.code} s={s} group={group} criteria={criteria} measured={measured} analysis={analysis} />)}
        </ul>
        {limit && items.length > limit && (
          <button type="button" className="pen-link mt-4" onClick={() => setAll((a) => !a)}>
            {all ? t("reading.showFewer") : t("reading.showAll", { n: items.length })}
          </button>
        )}
      </div>
    </section>
  );
}

/** Shown first when a likely finding can be a sign of reduced blood flow or a blocked heart signal. */
// any "likely" call counts here, "possible" ones too: 112 advice is never weakened by how rare a finding is
export function EmergencyBanner({ statements }: { statements: Statement[] }) {
  const t = useT();
  const urgent = urgentLikely(statements.filter((s) => s.call === "likely").map((s) => s.code));
  if (!urgent.length) return null;
  return (
    <div role="alert" className="rd-urgent">
      <p>{t("reading.emergency.title").split(/(112)/).map((x, i) => (x === "112" ? <a key={i} href="tel:112">112</a> : x))}</p>
      <p>{t("reading.emergency.body")}</p>
    </div>
  );
}

/** The 71 findings in three honest groups, told by the current lens. Likely first (most important first in Me and
 * Learner), the rest a click away. */
export function CallList({ statements, criteria, measured, analysis }: { statements: Statement[]; criteria?: Criteria | null; measured?: boolean; /** for "Show me where" */ analysis?: Analysis }) {
  const t = useT();
  const lens = useLens();
  const g = groupCalls(statements);
  if (lens !== "clinician") {
    const rank = (s: Statement) => CARE_ORDER[findingFor(s.code)?.care ?? "calm"];
    g.likely = [...g.likely].sort((a, b) => rank(a) - rank(b) || b.probability - a.probability);
  }
  const nothingLikely = g.likely.length === 0 && g.possible.length === 0 && g.uncalled.length === 0;
  return (
    <div className="calls">
      {nothingLikely && <p className="lede">{t("reading.nothingLikely")}</p>}
      <Group group="likely" items={g.likely} open criteria={criteria} measured={measured} analysis={analysis} />
      <Group group="possible" items={g.possible} open criteria={criteria} measured={measured} analysis={analysis} />
      <Group group="uncalled" items={g.uncalled} open limit={10} criteria={criteria} />
      <Group group="cantTell" items={g.cantTell} open={g.likely.length === 0} limit={12} criteria={criteria} />
      <Group group="unlikely" items={g.unlikely} open={false} limit={12} criteria={criteria} />
    </div>
  );
}
