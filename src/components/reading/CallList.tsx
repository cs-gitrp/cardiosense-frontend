"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { ChevronDown, Siren } from "lucide-react";
import { auc, groupCalls, pct } from "@/lib/cardiosense/reading";
import { CARE_ORDER, SOURCES, findingFor, urgentLikely, type Care } from "@/lib/cardiosense/findings";
import { learnHref } from "@/lib/cardiosense/findings/slug";
import type { Criteria, Statement } from "@/lib/cardiosense/types";
import { CriteriaNote } from "./Criteria";
import { useT } from "@/lib/i18n/useT";
import { useLang, useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";

type GroupKey = "likely" | "cantTell" | "unlikely" | "uncalled";

const TONE: Record<GroupKey, { dot: string; bar: string; text: string; ring: string }> = {
  likely: { dot: "bg-likely-mark", bar: "bg-likely-mark", text: "text-likely", ring: "border-[color:var(--heart-line)]" },
  cantTell: { dot: "bg-unsure-mark", bar: "bg-unsure-mark", text: "text-unsure", ring: "border-[color:var(--call-unsure-line)]" },
  unlikely: { dot: "bg-unlikely-mark", bar: "bg-unlikely-mark", text: "text-unlikely", ring: "border-line-strong" },
  uncalled: { dot: "bg-ink-3", bar: "bg-ink-3", text: "text-ink-2", ring: "border-line-strong" },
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
export function StatementRow({ s, group, criteria }: { s: Statement; group: GroupKey; criteria?: Criteria | null }) {
  const lens = useLens();
  const lang = useLang();
  const t = useT();
  const f = findingFor(s.code);
  const [open, setOpen] = useState(group === "likely" && lens !== "clinician");
  const detailId = useId();
  const showPlain = lens !== "clinician" && f;

  return (
    <li className="py-3" data-guide-field={`diagnosis.statements.${s.code}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-[15px] leading-snug text-ink">{s.name}</span>
            {lens === "clinician" && <span className="font-mono text-[11px] text-ink-3">{s.code}</span>}
            {f && <Link href={learnHref(s.code)} className="text-[12.5px] font-medium text-ink-3 underline decoration-line underline-offset-2 hover:text-heart">{t("learn.learnAbout")}</Link>}
          </div>
        </div>
        {group === "likely" && f && lens !== "clinician" && <CareChip care={f.care} />}
        {lens !== "me" && <span className={cn("font-mono text-sm tabular-nums", TONE[group].text)}>{pct(s.probability, lens === "clinician" ? 1 : 0)}</span>}
      </div>

      {lens !== "me" && (
        <div className="mt-2 flex items-center gap-3">
          <Bar s={s} group={group} />
          {lens === "clinician" && (
            <span className="shrink-0 font-mono text-[11px] text-ink-3">
              {s.threshold != null && <>{t("reading.cutoff")} {pct(s.threshold, 1)} · </>}
              {s.test_auc != null && <>{t("reading.testAuc")} {auc(s.test_auc)}</>}
            </span>
          )}
        </div>
      )}

      {f && (showPlain ? (
        <>
          {!open && (
            <button type="button" className="mt-1 text-[13px] font-medium text-ink-3 hover:text-heart" aria-expanded={false} aria-controls={detailId} onClick={() => setOpen(true)}>
              {t("reading.whatIsThis")}
            </button>
          )}
          <div id={detailId} hidden={!open} className="mt-1.5 space-y-2">
            <p className="text-[14px] leading-relaxed text-ink-2">{f.me[lang]}</p>
            {lens === "learner" && (
              <p className="rounded-[10px] border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink-2">
                <span className="label-mono mr-2">{t("reading.howToSpot")}</span>{f.spot}
              </p>
            )}
          </div>
        </>
      ) : (
        <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-3">
          <span className="font-medium text-ink-2">{t("reading.criteria")}:</span> {f.spot}{" "}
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
    </li>
  );
}

function Group({ group, items, open: startOpen, limit, criteria }: { group: GroupKey; items: Statement[]; open: boolean; limit?: number; criteria?: Criteria | null }) {
  const t = useT();
  const [open, setOpen] = useState(startOpen);
  const [all, setAll] = useState(false);
  const id = useId();
  const tone = TONE[group];
  if (!items.length) return null;
  const shown = all || !limit ? items : items.slice(0, limit);
  return (
    <section className={cn("rounded-[14px] border bg-surface", tone.ring)}>
      <button type="button" className="flex w-full items-center gap-3 px-5 py-4 text-left" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", tone.dot)} aria-hidden />
        <span className="font-display text-base font-semibold text-ink">{t(`reading.calls.${group}`)}</span>
        <span className="font-mono text-sm text-ink-3">{items.length}</span>
        <ChevronDown size={18} className={cn("ml-auto text-ink-3 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <div id={id} hidden={!open} className="px-5 pb-4">
        <p className="mb-1 text-sm text-ink-2">{t(`reading.calls.${group}Hint`)}</p>
        <ul className="divide-y divide-line">
          {shown.map((s) => <StatementRow key={s.code} s={s} group={group} criteria={criteria} />)}
        </ul>
        {limit && items.length > limit && (
          <button type="button" className="mt-2 text-sm font-medium text-heart hover:underline" onClick={() => setAll((a) => !a)}>
            {all ? t("reading.showFewer") : t("reading.showAll", { n: items.length })}
          </button>
        )}
      </div>
    </section>
  );
}

/** Shown first when a likely finding can be a sign of reduced blood flow or a blocked heart signal. */
export function EmergencyBanner({ statements }: { statements: Statement[] }) {
  const t = useT();
  const urgent = urgentLikely(statements.filter((s) => s.call === "likely").map((s) => s.code));
  if (!urgent.length) return null;
  return (
    <div role="alert" className="flex items-start gap-3 rounded-[14px] border border-[color:var(--heart-line)] bg-heart-soft px-5 py-4">
      <Siren size={20} className="mt-0.5 shrink-0 text-heart" aria-hidden />
      <div>
        <p className="font-medium text-ink">{t("reading.emergency.title")}</p>
        <p className="mt-0.5 text-sm text-ink-2">{t("reading.emergency.body")}</p>
      </div>
    </div>
  );
}

/** The 71 findings in three honest groups, told by the current lens. Likely first (most important first in Me and
 * Learner), the rest a click away. */
export function CallList({ statements, criteria }: { statements: Statement[]; criteria?: Criteria | null }) {
  const t = useT();
  const lens = useLens();
  const g = groupCalls(statements);
  if (lens !== "clinician") {
    const rank = (s: Statement) => CARE_ORDER[findingFor(s.code)?.care ?? "calm"];
    g.likely = [...g.likely].sort((a, b) => rank(a) - rank(b) || b.probability - a.probability);
  }
  const nothingLikely = g.likely.length === 0 && g.uncalled.length === 0;
  return (
    <div className="space-y-3">
      {nothingLikely && <p className="rounded-[14px] border border-line bg-surface-2 px-5 py-4 text-sm text-ink-2">{t("reading.nothingLikely")}</p>}
      <Group group="likely" items={g.likely} open criteria={criteria} />
      <Group group="uncalled" items={g.uncalled} open limit={10} criteria={criteria} />
      <Group group="cantTell" items={g.cantTell} open={g.likely.length === 0} limit={12} criteria={criteria} />
      <Group group="unlikely" items={g.unlikely} open={false} limit={12} criteria={criteria} />
    </div>
  );
}
