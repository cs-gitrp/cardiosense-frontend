"use client";
import Link from "next/link";
import { Activity, ChevronRight, MessageSquareText } from "lucide-react";
import { formatDay } from "@/components/keep/useKeep";
import { SymptomChips } from "@/components/keep/Symptoms";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { stripStatus, stripTime, type StripStatus } from "@/lib/watch/strip";
import type { StripMeta } from "@/lib/watch/types";
import { cn } from "@/lib/utils";

/** Calm colours only: green for the watch's own normal, amber marks for "look here", grey otherwise. Never red. */
const DOT: Record<StripStatus, string> = { classified: "bg-ok", reason: "bg-unsure-mark", noReason: "bg-unsure-mark", af: "bg-unsure-mark", other: "bg-ink-3" };

export function useStatusLabel() {
  const t = useT();
  return (s: StripStatus) => t(`watch.status.${s}`);
}

export function StatusDot({ m }: { m: StripMeta }) {
  const label = useStatusLabel();
  const s = stripStatus(m);
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-ink-2" data-status={s}>
      <span className={cn("h-2 w-2 shrink-0 rounded-full", DOT[s])} aria-hidden />{label(s)}
    </span>
  );
}

/** "Watch: “Inconclusive”" with the watch's own words kept as they are. */
export function useSaid() {
  const t = useT();
  return (m: Pick<StripMeta, "label">) => (m.label ? t("watch.card.said", { label: m.label }) : t("watch.card.noLabel"));
}

export function useEarlyText() {
  const t = useT();
  const lens = useLens();
  return (m: Pick<StripMeta, "early" | "counts" | "typed">) => {
    if (!m.typed) return t("watch.card.untyped");
    const head = m.early === 0 ? t("watch.card.earlyNone") : m.early === 1 ? t("watch.card.earlyOne") : t("watch.card.early", { n: m.early });
    if (m.early === 0) return head;
    const split = lens === "me" ? t("watch.card.split", { s: m.counts.S, v: m.counts.V }) : t("watch.card.splitClin", { s: m.counts.S, v: m.counts.V });
    return `${head} · ${split}`;
  };
}

export function useRateText() {
  const t = useT();
  const lens = useLens();
  return (m: Pick<StripMeta, "rate">) => {
    if (!m.rate) return null;
    const v = Math.round(m.rate.avg);
    return lens !== "me" && m.rate.min != null && m.rate.max != null
      ? t("watch.card.rateRange", { v, lo: Math.round(m.rate.min), hi: Math.round(m.rate.max) })
      : t("watch.card.rate", { v });
  };
}

/** "5 Dec 2026, 21:10" on the watch's own clock. */
export const stripWhen = (m: Pick<StripMeta, "day" | "recorded">) => {
  const time = stripTime(m.recorded);
  return time ? `${formatDay(m.day)}, ${time}` : formatDay(m.day);
};

/** One strip in a list: time, the watch's words, our status, early beats and rate. The whole card opens the strip. */
export function StripRow({ m, compact = false }: { m: StripMeta; compact?: boolean }) {
  const t = useT();
  const said = useSaid();
  const early = useEarlyText();
  const rate = useRateText();
  const r = rate(m);
  return (
    <Link href={`/my-heart/watch/s/${encodeURIComponent(m.id)}`} data-testid="strip-row"
      aria-label={t("watch.card.open", { date: formatDay(m.day), time: stripTime(m.recorded) })}
      className="group flex items-start gap-3 rounded-[12px] border border-line bg-surface px-4 py-3 transition-colors hover:border-line-strong">
      <Activity size={18} className="mt-0.5 shrink-0 text-ink-3" aria-hidden />
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="font-mono text-sm tabular-nums text-ink">{stripTime(m.recorded) || formatDay(m.day)}</span>
          <span className="break-words font-medium text-ink">{said(m)}</span>
        </span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <StatusDot m={m} />
          {!compact && <span className="text-sm text-ink-2">{early(m)}</span>}
          {!compact && r && <span className="font-mono text-xs tabular-nums text-ink-2">{r}</span>}
          {m.note && (m.note.tags.length > 0 || m.note.text) && compact && <MessageSquareText size={14} className="text-ink-3" aria-hidden />}
        </span>
        {!compact && <SymptomChips note={m.note} />}
      </span>
      <ChevronRight size={16} className="mt-1 shrink-0 text-ink-3 group-hover:text-ink" aria-hidden />
    </Link>
  );
}
