"use client";
import Link from "next/link";
import { Check, Trash2 } from "lucide-react";
import { modelLabel } from "@/lib/cardiosense/reading";
import type { ReadingMeta } from "@/lib/keep/types";
import { useT } from "@/lib/i18n/useT";
import { useLens } from "@/lib/prefs/useLens";
import { cn } from "@/lib/utils";
import { SymptomChips } from "./Symptoms";
import { formatDay } from "./useKeep";

export function useStatusText() {
  const t = useT();
  return (s: ReadingMeta["summary"]["status"]) =>
    s === "ok" ? t("keep.timeline.read") : s === "caution" ? t("keep.timeline.caution") : s === "refused" ? t("keep.timeline.notRead") : t("keep.timeline.noReading");
}

export function useLikelyText() {
  const t = useT();
  return (n: number) => (n === 0 ? t("keep.timeline.likelyNone") : n === 1 ? t("keep.timeline.likelyOne") : t("keep.timeline.likelyMany", { n }));
}

const STATUS_DOT: Record<string, string> = { ok: "bg-likely-mark", caution: "bg-unsure-mark", refused: "bg-ink-3", unavailable: "bg-ink-3" };

/** The date a reading is known by: when it was recorded if the person said, else when it was saved. */
export function useWhen() {
  const t = useT();
  return (r: ReadingMeta) => (r.recordedAt ? t("keep.timeline.recorded", { date: formatDay(r.recordedAt) }) : t("keep.timeline.saved", { date: formatDay(r.savedAt) }));
}

/** Key numbers, by lens: Me the heart rate; Learner and Clinician add QRS and QTc. */
export function KeyNumbers({ r }: { r: ReadingMeta }) {
  const t = useT();
  const lens = useLens();
  const s = r.summary;
  const items = [
    s.hr != null && t("keep.timeline.hr", { v: Math.round(s.hr) }),
    lens !== "me" && s.qrs != null && t("keep.timeline.qrs", { v: Math.round(s.qrs) }),
    lens !== "me" && s.qtc != null && t("keep.timeline.qtc", { v: Math.round(s.qtc) }),
  ].filter(Boolean) as string[];
  if (!items.length) return null;
  return <span className="font-mono text-xs tabular-nums text-ink-2">{items.join(" · ")}</span>;
}

export function ReadingCard({ r, onDelete, selecting, selected, onSelect }: {
  r: ReadingMeta; onDelete: () => void; selecting: boolean; selected: boolean; onSelect: () => void;
}) {
  const t = useT();
  const lens = useLens();
  const status = useStatusText();
  const likely = useLikelyText();
  const when = useWhen();
  const s = r.summary;
  const read = s.status === "ok" || s.status === "caution";
  return (
    <li className={cn("panel flex items-start gap-3 p-4 transition-colors", selected && "border-[color:var(--heart-line)] bg-heart-soft")}>
      {selecting && (
        <button type="button" role="checkbox" aria-checked={selected} aria-label={t("keep.timeline.select", { title: r.title })} onClick={onSelect}
          className={cn("mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] border",
            selected ? "border-heart bg-heart text-[color:var(--on-heart)]" : "border-line-strong bg-surface")}>
          {selected && <Check size={15} aria-hidden />}
        </button>
      )}
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-xs text-ink-3">{when(r)}</p>
        <Link href={`/my-heart/r/${r.id}`} className="block break-words font-display text-base font-semibold text-ink hover:text-heart">{r.title}</Link>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
          <span className="inline-flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-full", STATUS_DOT[s.status])} aria-hidden />{status(s.status)}
          </span>
          {read && <span>{likely(s.likely.length)}{s.likely.length > 0 && <span className="text-ink-3">: {s.likely.slice(0, 3).map((l) => l.name).join(", ")}{s.likely.length > 3 ? "…" : ""}</span>}</span>}
          {read && lens !== "me" && s.cantTell > 0 && <span className="text-ink-3">{t("keep.timeline.cantTell", { n: s.cantTell })}</span>}
        </p>
        <KeyNumbers r={r} />
        {lens === "clinician" && s.model && <p className="font-mono text-[11px] text-ink-3">{t("keep.timeline.model", { name: modelLabel(s.model.name), version: s.model.version })}</p>}
        <SymptomChips note={r.note} />
      </div>
      {!selecting && (
        <button type="button" onClick={onDelete} className="btn-ghost shrink-0 !p-2" aria-label={t("keep.timeline.delete", { title: r.title })} title={t("keep.timeline.delete", { title: r.title })}>
          <Trash2 size={16} aria-hidden />
        </button>
      )}
    </li>
  );
}
